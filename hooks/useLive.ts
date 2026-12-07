"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BASE_PATH } from "@/lib/base-path";
import type { LiveEvent, Snapshot } from "@/lib/types";
import { FQ, peek, put } from "@/lib/fastquery";

export interface LiveApi {
  snapshot: Snapshot | null;
  viewers: number;
  connected: boolean;
  clientId: string;
  refetch: () => Promise<void>;
}

function getClientId(): string {
  if (typeof window === "undefined") return "";
  try {
    let id = localStorage.getItem("outchoke-client");
    if (!id) {
      id = `c${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
      localStorage.setItem("outchoke-client", id);
    }
    return id;
  } catch {
    return "c-anon";
  }
}

const SSE_MAX_FAILURES = 4; // then fall back to polling
const SEEN_EVENTS_MAX = 2000;

/**
 * Realtime layer: prefers SSE (`/api/stream`), degrades to polling
 * (`/api/events`) after repeated failures. Reconnects with exponential
 * backoff (1s → 15s), reconnects immediately when the tab becomes visible,
 * never stacks polls or snapshot fetches, and dedupes event ids at the
 * source so SSE/poll overlap can't double-apply anything. All event
 * handling is delegated to the consumer via `onEvent`.
 *
 * First-paint path (viewport-first doctrine): the SSR board arrives via
 * `initialSnapshot`; without one, the FastQuery precache seeds state
 * instantly while revalidation runs — network is never on the critical
 * path before something meaningful can render.
 */
export function useLive(
  onEvent: (e: LiveEvent) => void,
  initialSnapshot?: Snapshot | null
): LiveApi {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(initialSnapshot ?? null);
  const [viewers, setViewers] = useState(initialSnapshot?.viewers ?? 0);
  const [connected, setConnected] = useState(false);
  const [clientId, setClientId] = useState("");

  const cursorRef = useRef<number>(initialSnapshot?.lastEventId ?? 0);
  const clientIdRef = useRef<string>("");
  const esRef = useRef<EventSource | null>(null);
  const connectRef = useRef<() => void>(() => {});
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollAbortRef = useRef<AbortController | null>(null);
  const pollBusyRef = useRef(false);
  const failuresRef = useRef(0);
  const fallbackRef = useRef(false);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const snapshotBusyRef = useRef(false);
  const snapshotAbortRef = useRef<AbortController | null>(null);
  const snapshotRef = useRef<Snapshot | null>(null); // initial-load retry guard
  const seenIdsRef = useRef<Set<string>>(new Set());
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;
  // Deploy self-invalidation: board/ticker fold code lives in the bundle, so
  // when the server reports a different build, the tab's JS is stale no
  // matter how fresh its data is — reload once onto the new bundle.
  const deployIdRef = useRef<string | null>(null);
  const reloadingRef = useRef(false);

  const refetch = useCallback(async () => {
    // Single in-flight snapshot fetch: visibility resync, 45s timer and
    // post-submit resync can fire together — they share one request.
    if (snapshotBusyRef.current) return;
    snapshotBusyRef.current = true;
    const ac = new AbortController();
    snapshotAbortRef.current = ac;
    try {
      const res = await fetch(BASE_PATH + "/api/projects", { cache: "no-store", signal: ac.signal });
      if (!res.ok) return;
      const sha = res.headers.get("x-deploy-id");
      if (sha) {
        if (deployIdRef.current && deployIdRef.current !== sha) {
          if (!reloadingRef.current) {
            reloadingRef.current = true;
            window.location.reload();
          }
          return;
        }
        deployIdRef.current = sha;
      }
      const snap = (await res.json()) as Snapshot;
      setSnapshot(snap);
      snapshotRef.current = snap;
      // Precache write-back via FastQuery — coalesced + skip-if-unchanged,
      // so the next boot paints from here instead of waiting on the wire.
      void put(FQ.snapshotKey, snap, FQ.SNAPSHOT_VER);
      if (snap.lastEventId > cursorRef.current) cursorRef.current = snap.lastEventId;
    } catch {
      /* offline — retry on next cycle */
    } finally {
      snapshotBusyRef.current = false;
      snapshotAbortRef.current = null;
    }
  }, []);

  const ingest = useCallback((events: LiveEvent[]) => {
    const seen = seenIdsRef.current;
    for (const e of events) {
      // Board-mutating events older than the cursor are already baked into
      // the adopted snapshot — folding them again double-counts. Seen-id
      // dedupe alone can't catch a pre-snapshot `since=0` backlog replay.
      if (e.type !== "viewers") {
        const numericId = Number(e.id);
        if (Number.isFinite(numericId) && numericId <= cursorRef.current) continue;
      }
      if (seen.has(e.id)) continue; // SSE reconnects + polling can overlap
      seen.add(e.id);
      if (seen.size > SEEN_EVENTS_MAX) seen.clear();
      if (e.type === "viewers") {
        if (typeof e.viewers === "number") setViewers(e.viewers);
        continue;
      }
      const numericId = Number(e.id);
      if (Number.isFinite(numericId)) cursorRef.current = Math.max(cursorRef.current, numericId);
      onEventRef.current(e);
    }
  }, []);

  const startPolling = useCallback(() => {
    if (fallbackRef.current) return;
    fallbackRef.current = true;
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    esRef.current?.close();
    esRef.current = null;
    setConnected(false);
    const poll = async () => {
      if (pollBusyRef.current) return; // never stack a slow poll on the next
      pollBusyRef.current = true;
      const ac = new AbortController();
      pollAbortRef.current = ac;
      try {
        const res = await fetch(
          `${BASE_PATH}/api/events?since=${cursorRef.current}&clientId=${clientIdRef.current}`,
          { cache: "no-store", signal: ac.signal }
        );
        if (res.ok) {
          const data = (await res.json()) as { events: LiveEvent[]; viewers: number };
          setConnected(true);
          setViewers(data.viewers);
          ingest(data.events);
        }
      } catch {
        setConnected(false);
      } finally {
        pollBusyRef.current = false;
        pollAbortRef.current = null;
      }
    };
    poll();
    pollRef.current = setInterval(poll, 1500);
  }, [ingest]);

  const connect = useCallback(() => {
    if (fallbackRef.current || typeof window === "undefined") return;
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    esRef.current?.close();
    const es = new EventSource(
      `${BASE_PATH}/api/stream?since=${cursorRef.current}&clientId=${clientIdRef.current}`
    );
    esRef.current = es;
    es.onopen = () => {
      failuresRef.current = 0;
      setConnected(true);
    };
    es.onmessage = (msg) => {
      try {
        ingest([JSON.parse(msg.data) as LiveEvent]);
      } catch {
        /* skip malformed */
      }
    };
    es.onerror = () => {
      setConnected(false);
      try {
        es.close();
      } catch {
        /* already closed */
      }
      if (esRef.current === es) esRef.current = null;
      if (fallbackRef.current) return;
      // We drive reconnection ourselves: exponential backoff 1s → 15s,
      // then polling fallback. (Normal 60s serverless cycle: one error,
      // reconnect ~1s later, open resets the counter.)
      failuresRef.current += 1;
      if (failuresRef.current >= SSE_MAX_FAILURES) {
        startPolling();
        return;
      }
      const delay = Math.min(15_000, 1000 * 2 ** (failuresRef.current - 1));
      reconnectTimerRef.current = setTimeout(() => {
        reconnectTimerRef.current = null;
        if (!fallbackRef.current) connect();
      }, delay);
    };
  }, [ingest, startPolling]);

  useEffect(() => {
    clientIdRef.current = getClientId();
    setClientId(clientIdRef.current);
    // Bootstrap ordering matters: the stream's `since` cursor comes from the
    // snapshot's lastEventId — open SSE only after the first snapshot (or
    // after retries are exhausted) or the server replays history the
    // snapshot already includes and the board double-counts it. The cursor
    // starts from whatever the SSR/precached snapshot established above.
    let bootConnected = false;
    const bootConnect = () => {
      if (bootConnected || fallbackRef.current) return;
      bootConnected = true;
      connect();
    };
    const boot = () => {
      void refetch().then(bootConnect, bootConnect);
    };
    if (initialSnapshot) boot();
    else {
      // No SSR board on this entry — restore from precache instantly (stale
      // is fine; revalidation is milliseconds behind), then hit the wire.
      void peek<Snapshot>(FQ.snapshotKey, FQ.SNAPSHOT_VER).then((cached) => {
        if (!snapshotRef.current && cached) {
          setSnapshot(cached);
          snapshotRef.current = cached;
          setViewers((v) => v || cached.viewers);
          if (cached.lastEventId > cursorRef.current) cursorRef.current = cached.lastEventId;
        }
        boot();
      });
    }
    connectRef.current = bootConnect;

    // Initial-load retries: a transient API failure must never leave the app
    // stuck on the loading skeleton — retry with backoff until first snapshot.
    let cancelled = false;
    let attempt = 0;
    const retryInitial = () => {
      setTimeout(
        async () => {
          if (cancelled || snapshotRef.current) return;
          await refetch();
          attempt += 1;
          bootConnect();
          if (!cancelled && !snapshotRef.current && attempt < 8) retryInitial();
        },
        Math.min(800 * 2 ** attempt, 8000)
      );
    };
    retryInitial();

    const resync = () => {
      if (document.visibilityState !== "visible") return;
      failuresRef.current = 0; // tab's back — reconnect eagerly
      refetch();
      if (fallbackRef.current) return;
      // null = waiting in backoff, CLOSED = gave up: reconnect now.
      if (!esRef.current || esRef.current.readyState === EventSource.CLOSED) connectRef.current();
    };
    document.addEventListener("visibilitychange", resync);
    const resyncTimer = setInterval(resync, 45_000);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", resync);
      clearInterval(resyncTimer);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      esRef.current?.close();
      if (pollRef.current) clearInterval(pollRef.current);
      pollAbortRef.current?.abort();
      snapshotAbortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { snapshot, viewers, connected, clientId, refetch };
}
