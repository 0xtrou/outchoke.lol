"use client";

import { usePathname } from "next/navigation";
import { BASE_PATH } from "@/lib/base-path";

import { useEffect, useState } from "react";
import { Ticker } from "@/components/Ticker";
import { ActivityTicker, type TickerEntry } from "@/components/ActivityTicker";
import { isTickerEvent, tickerEntryFrom } from "@/lib/tickerText";
import type { LiveEvent, RankedProject } from "@/lib/types";

// ── per-tab singleton ───────────────────────────────────────────────────────
// One tail-replay + one SSE connection + one board poll feed BOTH the top
// marquee and the bottom activity list on every screen. Module-level state
// survives route changes; listeners trigger re-renders on commit.
let started = false;
let board: RankedProject[] = [];
let entries: TickerEntry[] = [];
let since = 0;
let es: EventSource | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
const seen = new Set<string>();
const listeners = new Set<() => void>();

// tickers speak DOMAINS — the registry id is the registrable root itself
function nameOf(id: string): string {
  return board.find((p) => p.id === id)?.id ?? id;
}

function emit() {
  listeners.forEach((l) => l());
}

function ingest(events: LiveEvent[], opts?: { silent?: boolean }) {
  let changed = false;
  for (const e of events) {
    if (e.type === "viewers") continue;
    const numericId = Number(e.id);
    if (Number.isFinite(numericId)) {
      if (numericId <= since && !opts?.silent) continue;
      since = Math.max(since, numericId);
    }
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    if (seen.size > 2000) seen.clear();
    if (!isTickerEvent(e)) continue;
    const entry = tickerEntryFrom(e, nameOf);
    if (!entry) continue;
    entries = [{ ...entry, silent: opts?.silent }, ...entries].slice(0, 12);
    changed = true;
  }
  if (changed) emit();
}

async function loadBoard() {
  try {
    const res = await fetch(BASE_PATH + "/api/projects", { cache: "no-store" });
    if (!res.ok) return;
    const snap = (await res.json()) as { projects: RankedProject[] };
    board = snap.projects ?? [];
    emit();
  } catch {
    /* offline — next cycle retries */
  }
}

function connect() {
  es?.close();
  es = new EventSource(`${BASE_PATH}/api/stream?since=${since}`);
  es.onmessage = (msg) => {
    try {
      ingest([JSON.parse(msg.data) as LiveEvent]);
    } catch {
      /* malformed frame */
    }
  };
  es.onerror = () => {
    es?.close();
    es = null;
    if (!reconnectTimer) {
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, 3000);
    }
  };
}

// Feed routes supply pre-built rows from the board worker (primeTickerEntries)
// — while that external feed is live, the private SSE/replay/fold pipeline
// here stays suspended: one stream per tab, zero main-thread text building.
let suspended = false;

function suspendPrivate() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  es?.close();
  es = null;
}

function resumePrivate() {
  if (!suspended || typeof window === "undefined") return;
  if (!es && !reconnectTimer && started) connect(); // cursor keeps position — no replay dupes
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;

  (async () => {
    // history first (silent), anchored at the newest window edge; the max id
    // seeds the SSE cursor so nothing replays twice. Suppressed while a feed
    // route owns the tickers — the worker seeds those rows itself.
    if (!suspended) {
      try {
        const res = await fetch(BASE_PATH + "/api/events?since=0&tail=1", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as { events: LiveEvent[] };
          // /api/events pages ascending; prepending while walking that order
          // lands the NEWEST entry at index 0 — what both tickers expect.
          // (An extra .reverse() here flips it back to oldest-first and the
          // slice caps silently eat the freshest actions.)
          ingest([...data.events], { silent: true });
        }
      } catch {
        /* offline */
      }
    }
    // Board poll survives suspension either way — the top marquee's rank
    // items are built from this snapshot (45s cadence, cheap).
    await loadBoard();
    if (!suspended) connect();

    setInterval(() => {
      if (entries.length > 8) {
        entries = entries.slice(0, 8);
        emit();
      }
    }, 8000);
    setInterval(loadBoard, 45_000);
  })();
}

/**
 * Hand finished ticker rows into the store. Callers pass WORKER-built entries
 * (text already composed off the main thread) in batch-chronological order;
 * they land newest-first. Deduped by event id against everything already
 * shown (replay/live overlap included).
 */
export function primeTickerEntries(incoming: TickerEntry[]): void {
  if (!incoming.length) return;
  const fresh = incoming.filter((e) => !seen.has(e.id));
  if (!fresh.length) return;
  for (const e of fresh) {
    seen.add(e.id);
    if (seen.size > 2000) seen.clear();
  }
  // oldest→newest batch order + prepend ⇒ newest at index 0, same contract
  // as ingest()
  entries = [...fresh.slice().reverse(), ...entries].slice(0, 12);
  emit();
}

/** Toggle the private SSE/replay pipeline (feed routes own the tickers).
 *  Board polling for the rank marquee keeps running either way. */
export function suspendPrivateTicker(on: boolean): void {
  if (suspended === on) return;
  suspended = on;
  if (on) suspendPrivate();
  else {
    start(); // pipeline never booted (feed route held it from mount)
    resumePrivate();
  }
}

/**
 * Layout-level chrome: top marquee + bottom activity list on every screen.
 * Declined devices get zero action surfaces — component renders nothing there.
 */
export function SiteTickers() {
  const [, bump] = useState(0);
  // Private-space policy:
  //   • /console/receipt/*  → standalone document: NOTHING renders
  //   • /terms /privacy /disclaimer → legal documents: NOTHING renders
  //     (both mobile and desktop variants ride this single host)
  //   • /console            → rank marquee stays, activity bubbles stay out
  //   • everywhere else     → full chrome
  const pathname = usePathname();
  const isReceiptDoc = pathname.startsWith("/console/receipt");
  const isLegalDoc =
    pathname === "/terms" || pathname === "/privacy" || pathname === "/disclaimer";
  const suppressed = isReceiptDoc || isLegalDoc;
  const isConsole = !suppressed && pathname.startsWith("/console");

  useEffect(() => {
    if (suppressed) return;

    const onCommit = () => bump((v) => v + 1);
    listeners.add(onCommit);
    start();
    return () => {
      listeners.delete(onCommit);
    };
  }, [suppressed]);

  if (suppressed) return null;


  return (
    <>
      <div data-chromehide="print">
        <Ticker board={board} activity={isConsole ? [] : entries.slice(0, 8)} />
      </div>
      {!isConsole && (
        <div data-chromehide="print">
          <ActivityTicker entries={entries} />
        </div>
      )}
    </>
  );
}
