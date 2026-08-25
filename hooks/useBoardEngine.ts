"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LiveEvent, RankedProject } from "@/lib/types";
import type { BoardStats, TickerEntryOut, BannerOut } from "../workers/board.worker";

/**
 * Main-thread ⇄ board-worker bridge. Live events are buffered for a short
 * window (BURST_MS) and folded OFF-THREAD in one batch — the UI thread only
 * dispatches FX and commits the resulting state, so a vote/choke burst never
 * stalls rendering or the scroll pager.
 *
 * If workers are unavailable (ancient browser), falls back to a no-op engine
 * and the caller's snapshot path still renders the static board.
 */

const BURST_MS = 200;

export interface BoardEngineApi {
  ready: boolean;
  board: RankedProject[];
  stats: BoardStats | null;
  adoptSnapshot: (projects: RankedProject[]) => void;
  /** queue live events for the worker fold; FX side-effects run on cb now */
  pushEvents: (events: LiveEvent[]) => void;
}

interface WorkerOut {
  board: RankedProject[];
  stats: BoardStats | null;
  ticker: TickerEntryOut[];
  banners: BannerOut[];
  chartTicks: string[];
}

export function useBoardEngine(onDerived?: (out: WorkerOut) => void): BoardEngineApi {
  const [ready, setReady] = useState(false);
  const [board, setBoard] = useState<RankedProject[]>([]);
  const [stats, setStats] = useState<BoardStats | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const bufferRef = useRef<LiveEvent[]>([]);
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onDerivedRef = useRef(onDerived);
  onDerivedRef.current = onDerived;
  // CSP/policy can kill worker creation at RUNTIME (constructor succeeds,
  // script load fails) — track that and fall back to the main thread.
  const workerDeadRef = useRef(false);
  const workerAnsweredRef = useRef(false);
  const pendingSnapshotRef = useRef<RankedProject[] | null>(null);
  const snapshotFallbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Main-thread fold (mirror of the worker's snapshot path) — last-resort
  // liveness guarantee: the board renders even if workers are blocked.
  const adoptOnMainThread = useCallback((projects: RankedProject[]) => {
    const sorted = [...projects].sort(
      (a, b) => b.usdCents - a.usdCents || a.createdAt - b.createdAt
    );
    const board = sorted.map((p, i) => ({ ...p, rank: i + 1 }));
    let views = 0;
    let cents = 0;
    let chokes = 0;
    for (const p of board) {
      views += p.views ?? 0;
      cents += p.usdCents;
      chokes += p.clicks;
    }
    setBoard(board);
    const stats = board.length ? { totalViews: views, ppc: cents / Math.max(chokes, 1) / 100 } : null;
    setStats(stats);
    onDerivedRef.current?.({ board, stats, ticker: [], banners: [], chartTicks: [] });
  }, []);

  useEffect(() => {
    let w: Worker | null = null;
    try {
      w = new Worker(new URL("../workers/board.worker.ts", import.meta.url), {
        type: "module",
      });
    } catch {
      return; // no worker support — snapshot fallback path covers rendering
    }
    workerRef.current = w;
    w.onmessage = (ev: MessageEvent<WorkerOut>) => {
      workerAnsweredRef.current = true;
      pendingSnapshotRef.current = null;
      const out = ev.data;
      setBoard(out.board);
      setStats(out.stats);
      onDerivedRef.current?.(out);
    };
    w.onerror = () => {
      // script blocked (CSP) or crashed — go main-thread from now on
      workerDeadRef.current = true;
      workerRef.current = null;
      if (pendingSnapshotRef.current) {
        const pending = pendingSnapshotRef.current;
        pendingSnapshotRef.current = null;
        adoptOnMainThread(pending);
      }
    };
    setReady(true);
    return () => {
      w?.terminate();
      workerRef.current = null;
      workerDeadRef.current = false;
      workerAnsweredRef.current = false;
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
      if (snapshotFallbackTimer.current) clearTimeout(snapshotFallbackTimer.current);
      setReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flush = useCallback(() => {
    flushTimerRef.current = null;
    const events = bufferRef.current;
    bufferRef.current = [];
    if (events.length && workerRef.current) {
      workerRef.current.postMessage({ t: "events", events });
    }
  }, []);

  const pushEvents = useCallback(
    (events: LiveEvent[]) => {
      if (!events.length) return;
      if (!workerRef.current || workerDeadRef.current) return; // fallback path: static board
      bufferRef.current.push(...events);
      // coalesce bursts → one worker round-trip → one React commit
      if (!flushTimerRef.current) {
        flushTimerRef.current = setTimeout(flush, BURST_MS);
      }
    },
    [flush]
  );

  const adoptSnapshot = useCallback(
    (projects: RankedProject[]) => {
      // snapshot is the source of truth — drop any buffered deltas from the
      // pre-snapshot epoch, they're already baked in.
      bufferRef.current = [];
      if (flushTimerRef.current) {
        clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      if (workerRef.current && !workerDeadRef.current) {
        pendingSnapshotRef.current = projects;
        workerRef.current.postMessage({ t: "snapshot", projects });
        // Liveness watchdog: if the worker never answers (blocked script,
        // frozen tab worker), render on the main thread instead of showing
        // an eternal skeleton.
        if (snapshotFallbackTimer.current) clearTimeout(snapshotFallbackTimer.current);
        snapshotFallbackTimer.current = setTimeout(() => {
          if (!workerAnsweredRef.current && pendingSnapshotRef.current) {
            const pending = pendingSnapshotRef.current;
            pendingSnapshotRef.current = null;
            workerDeadRef.current = true;
            workerRef.current = null;
            adoptOnMainThread(pending);
          }
        }, 2500);
        return;
      }
      adoptOnMainThread(projects);
    },
    [adoptOnMainThread]
  );

  return { ready, board, stats, adoptSnapshot, pushEvents };
}
