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

  useEffect(() => {
    let w: Worker | null = null;
    try {
      w = new Worker(new URL("../workers/board.worker.ts", import.meta.url), {
        type: "module",
      });
    } catch {
      return; // no worker support — static board only
    }
    workerRef.current = w;
    w.onmessage = (ev: MessageEvent<WorkerOut>) => {
      const out = ev.data;
      setBoard(out.board);
      setStats(out.stats);
      onDerivedRef.current?.(out);
    };
    setReady(true);
    return () => {
      w?.terminate();
      workerRef.current = null;
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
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
      bufferRef.current.push(...events);
      // coalesce bursts → one worker round-trip → one React commit
      if (!flushTimerRef.current) {
        flushTimerRef.current = setTimeout(flush, BURST_MS);
      }
    },
    [flush]
  );

  const adoptSnapshot = useCallback((projects: RankedProject[]) => {
    // snapshot is the source of truth — drop any buffered deltas from the
    // pre-snapshot epoch, they're already baked in.
    bufferRef.current = [];
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    workerRef.current?.postMessage({ t: "snapshot", projects });
  }, []);

  return { ready, board, stats, adoptSnapshot, pushEvents };
}
