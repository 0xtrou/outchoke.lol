"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LiveEvent, RankedProject } from "@/lib/types";
import type { BoardStats, FoldResult } from "@/lib/compute-jobs";
import { createBoardEngineState } from "@/lib/compute-jobs";
import { compute } from "@/lib/compute";

/**
 * Main-thread ⇄ compute-factory bridge for the board fold engine. Live
 * events are buffered for a short window (BURST_MS) and folded OFF-THREAD
 * in one batch — the UI thread only dispatches FX and commits the resulting
 * state, so a vote/choke burst never stalls rendering or the scroll pager.
 *
 * Fold/snapshot/replay implementations live in lib/compute-jobs.ts, executed
 * by the factory's worker. Workers blocked or job timed out → the SAME
 * registry code runs inline (fail-open, never fail-frozen).
 */

const BURST_MS = 200;

export interface BoardEngineApi {
  ready: boolean;
  board: RankedProject[];
  stats: BoardStats | null;
  adoptSnapshot: (projects: RankedProject[]) => void;
  /** queue live events for the worker fold; FX side-effects run on cb now */
  pushEvents: (events: LiveEvent[]) => void;
  /** history-seed ticker rows only — never mutates counters */
  postReplay: (events: LiveEvent[]) => void;
}

export function useBoardEngine(
  onDerived?: (out: FoldResult) => void,
  bootstrapProjects?: RankedProject[] | null
): BoardEngineApi {
  // Synchronous first render from the shared registry — pure + deterministic,
  // so SSR and hydration produce identical markup and the viewport paints a
  // REAL slide before any worker message arrives.
  const [boot] = useState(() => {
    if (!bootstrapProjects?.length) return null;
    return createBoardEngineState().snapshot(bootstrapProjects);
  });
  const [ready, setReady] = useState(false);
  const [board, setBoard] = useState<RankedProject[]>(() => boot?.board ?? []);
  const [stats, setStats] = useState<BoardStats | null>(() => boot?.stats ?? null);

  const bufferRef = useRef<LiveEvent[]>([]);
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onDerivedRef = useRef(onDerived);
  onDerivedRef.current = onDerived;

  // Main-thread fallback state — identical shared registry the worker runs,
  // instantiated only if a job actually falls back.
  const fallbackRef = useRef<ReturnType<typeof createBoardEngineState> | null>(null);
  const fallbackSvc = useCallback(() => {
    return (fallbackRef.current ??= createBoardEngineState());
  }, []);

  // Commit batching: identical values keep their previous identity so
  // consumers' effects and memos don't churn per fold.
  const commit = useCallback((out: FoldResult) => {
    setBoard(out.board);
    setStats((prev) =>
      prev &&
      out.stats &&
      prev.totalViews === out.stats.totalViews &&
      prev.totalPower === out.stats.totalPower &&
      prev.listed === out.stats.listed
        ? prev
        : out.stats
    );
    onDerivedRef.current?.(out);
  }, []);

  useEffect(() => {
    setReady(compute.probe() !== null);
    return () => {
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flush = useCallback(() => {
    flushTimerRef.current = null;
    const events = bufferRef.current;
    bufferRef.current = [];
    if (!events.length) return;
    void compute
      .run("board:fold", events, {
        timeoutMs: BURST_MS + 2500,
        fallback: (payload) => fallbackSvc().fold(payload),
      })
      .then(commit)
      .catch(() => {
        /* unreachable: fallback always fulfills */
      });
  }, [commit, fallbackSvc]);

  const pushEvents = useCallback(
    (events: LiveEvent[]) => {
      if (!events.length) return;
      bufferRef.current.push(...events);
      // coalesce bursts → one factory round-trip → one React commit
      if (!flushTimerRef.current) {
        flushTimerRef.current = setTimeout(flush, BURST_MS);
      }
    },
    [flush]
  );

  const postReplay = useCallback(
    (events: LiveEvent[]) => {
      if (!events.length) return;
      void compute
        .run("board:replay", events, {
          timeoutMs: 4000,
          fallback: (payload) => fallbackSvc().replay(payload),
        })
        .then(commit)
        .catch(() => {
          /* unreachable: fallback always fulfills */
        });
    },
    [commit, fallbackSvc]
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
      void compute
        .run("board:snapshot", projects, {
          timeoutMs: 2500, // old liveness watchdog lives inside the factory now
          fallback: (payload) => fallbackSvc().snapshot(payload),
        })
        .then(commit)
        .catch(() => {
          /* unreachable: fallback always fulfills */
        });
    },
    [commit, fallbackSvc]
  );

  // Stable identity: callbacks here are all mount-stable, and consumers'
  // handlers must depend on THIS object's functions (pushEvents etc.), not
  // re-create per board commit — a fresh outer object per render defeated
  // ProjectSlide's memo and re-rendered the whole feed on every fold.
  return useMemo(
    () => ({ ready, board, stats, adoptSnapshot, pushEvents, postReplay }),
    [ready, board, stats, adoptSnapshot, pushEvents, postReplay]
  );
}
