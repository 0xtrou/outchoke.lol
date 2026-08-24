/**
 * Tiny per-project subscription store for live chart refreshes.
 *
 * Why: a single global `liveTick` counter re-rendered the entire feed on
 * EVERY vote/tap event and made every mounted chart refetch — even when the
 * event belonged to a different project. With this store, App emits a tick
 * for the affected projectId only, and just the mounted chart for that
 * project (there is at most one — the active slide) refetches.
 *
 * Ticks are throttled (leading + trailing edge, 250ms) so a hype burst on one
 * project coalesces into at most ~4 chart fetches/second instead of one per
 * event.
 */

type Listener = () => void;

const THROTTLE_MS = 250;

const listeners = new Map<string, Set<Listener>>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const lastRun = new Map<string, number>();

function fire(projectId: string): void {
  lastRun.set(projectId, Date.now());
  const set = listeners.get(projectId);
  if (set) for (const fn of set) fn();
}

/** Emit a live tick for one project (called from the SSE event handler). */
export function tickChart(projectId: string | undefined): void {
  if (!projectId || typeof window === "undefined") return;
  const set = listeners.get(projectId);
  if (!set || set.size === 0) return; // no chart mounted for this project

  const now = Date.now();
  if (now - (lastRun.get(projectId) ?? 0) >= THROTTLE_MS) {
    fire(projectId);
    return;
  }
  // Burst: one trailing flush per window absorbs the rest.
  if (!timers.has(projectId)) {
    timers.set(
      projectId,
      setTimeout(() => {
        timers.delete(projectId);
        fire(projectId);
      }, THROTTLE_MS)
    );
  }
}

/** Subscribe to ticks for a project. Returns an unsubscribe function. */
export function subscribeChartTick(projectId: string, fn: Listener): () => void {
  let set = listeners.get(projectId);
  if (!set) {
    set = new Set();
    listeners.set(projectId, set);
  }
  set.add(fn);
  return () => {
    set.delete(fn);
    if (set.size === 0) {
      listeners.delete(projectId);
      lastRun.delete(projectId);
      const t = timers.get(projectId);
      if (t) {
        clearTimeout(t);
        timers.delete(projectId);
      }
    }
  };
}
