/**
 * Compute factory job registry — shared by BOTH hosts of every job:
 *
 *   • workers/compute.worker.ts  (off main thread — the default host)
 *   • lib/compute.ts fallback    (main thread, only when workers are blocked)
 *
 * A job is `{ [kind]: { payload → result } }`. Every job MUST be a pure
 * module function here so the worker and the main-thread fallback run
 * identical code. Add new computes as registry entries and call them via
 * `compute.run(kind, payload)` — never hand-roll another Worker.
 */

import type { LiveEvent, RankedProject } from "./types";
import { tickerEntryFrom } from "./tickerText";
import { cleanLegacyDonor } from "./anon";
import { toPower } from "./power";

// ── board fold engine ───────────────────────────────────────────────────────

export interface BoardStats {
  totalViews: number;
  ppc: number;
  /** projects currently on the board */
  listed: number;
}

export interface TickerEntryOut {
  id: string;
  text: string;
  hot: boolean;
  projectId: string;
  rid?: number;
  receiptKind?: "vote" | "choke" | "submit";
  ts?: number;
  silent?: boolean; // history replay rows render without the slide-in pop
}

export interface BannerOut {
  id: string;
  text: string;
}

export interface FoldResult {
  board: RankedProject[];
  stats: BoardStats | null;
  ticker: TickerEntryOut[];
  banners: BannerOut[];
  chartTicks: string[];
}

/** Score = POWER + weighted engagement — mirrors board_v3's es exactly:
 * money enters the score as POWER (stored/10), never legacy cents. */
function score(p: RankedProject): number {
  return (
    toPower(p.usdCents) +
    (p.clicks ?? 0) * 3 +
    (p.views ?? 0) +
    (p.linkClicks ?? 0) +
    (p.pumpOpens ?? 0)
  );
}

/** Mirrors board_v3(): usd desc, POWER+engagement score desc, created asc. */
function rankSort(a: RankedProject, b: RankedProject) {
  return (
    b.usdCents - a.usdCents ||
    score(b) - score(a) ||
    a.createdAt - b.createdAt
  );
}

/** Identity-preserving re-rank: unchanged ranks keep object identity so
 *  memoized slides/rows skip re-rendering when relative order didn't move. */
function resort(projects: RankedProject[]): RankedProject[] {
  const sorted = [...projects].sort(rankSort);
  let same = true;
  const out = new Array<RankedProject>(sorted.length);
  for (let i = 0; i < sorted.length; i++) {
    const p = sorted[i];
    if (p.rank === i + 1) out[i] = p;
    else {
      same = false;
      out[i] = { ...p, rank: i + 1 };
    }
  }
  return same ? projects : out;
}

/**
 * One fold-engine instance (stateful closure). Each host creates its own —
 * normally exactly one exists, inside the compute-factory worker; the
 * main-thread fallback keeps its own if workers died.
 */
export function createBoardEngineState() {
  let board: RankedProject[] = [];

  // tickers speak DOMAINS — project.id IS the registrable root everywhere
  const nameOf = (projectId: string): string =>
    board.find((p) => p.id === projectId)?.id ?? projectId ?? "";

  function computeStats(): BoardStats | null {
    if (!board.length) return null;
    let views = 0;
    let cents = 0;
    let chokes = 0;
    for (const p of board) {
      views += p.views ?? 0;
      cents += p.usdCents;
      chokes += p.clicks;
    }
    // ppc speaks POWER like every other surface: toPower(Σstored)/Σchokes —
    // the legacy /100 USD fold rendered the sidebar 10x small.
    return { totalViews: views, ppc: toPower(cents) / Math.max(chokes, 1), listed: board.length };
  }

  // One id-ring across live folding AND history replay — the replay window can
  // overlap the SSE cursor, and a duplicate id must never render twice.
  const emittedTickerIds = new Set<string>();

  function emitTicker(e: LiveEvent, into: TickerEntryOut[], silent = false): void {
    if (!e.id || emittedTickerIds.has(e.id)) return;
    const entry = tickerEntryFrom(e, nameOf);
    if (!entry) return;
    if (emittedTickerIds.size > 800) emittedTickerIds.clear();
    emittedTickerIds.add(e.id);
    into.push(silent ? { ...entry, silent: true } : entry);
  }

  /** History-seed rows only: builds ticker copy WITHOUT touching counters
   *  (replayed events are already baked into whatever snapshot was adopted). */
  function tickerOnly(events: LiveEvent[]): TickerEntryOut[] {
    const out: TickerEntryOut[] = [];
    for (const e of events) emitTicker(e, out, true);
    return out;
  }

  /** Fold one batch of live events → new board + derived output. */
  function fold(events: LiveEvent[]): FoldResult {
    const ticker: TickerEntryOut[] = [];
    const banners: BannerOut[] = [];
    const chartTicks = new Set<string>();
    let mutated = false;

    for (const e of events) {
      switch (e.type) {
        case "vote": {
          const cents = e.amountCents ?? 0;
          board = board.map((p) =>
            p.id === e.projectId
              ? {
                  ...p,
                  usdCents: p.usdCents + cents,
                  votes: p.votes + 1,
                  engagements: (p.engagements ?? 0) + 1,
                  // live-refresh the strip — snapshots alone left it stale.
                  // label: opted-in name → anon# tag → legacy-safe donor blob
                  lastDonor: {
                    display:
                      e.name ||
                      e.uid ||
                      cleanLegacyDonor(e.donor) ||
                      "anon",
                    handle: e.name ?? "",
                    amountCents: cents,
                    tier: e.tier ?? "spice",
                    ts: e.ts,
                    rid: e.rid,
                  },
                }
              : p
          );
          board = resort(board);
          mutated = true;
          emitTicker(e, ticker);
          if (e.projectId) {
            chartTicks.add(e.projectId);
            chartTicks.add("system");
          }
          break;
        }
        case "clicks": {
          const n = e.n ?? 1;
          board = board.map((p) =>
            p.id === e.projectId
              ? { ...p, clicks: p.clicks + n, engagements: (p.engagements ?? 0) + n }
              : p
          );
          mutated = true;
          emitTicker(e, ticker);
          if (e.projectId) {
            chartTicks.add(e.projectId);
            chartTicks.add("system");
          }
          break;
        }
        case "metric": {
          const n = e.n ?? 1;
          // views/searches count toward their own tiles only; links/pumps feed
          // their own counters and every non-view/non-search feeds engagement.
          // Score itself is derived at render from POWER + clicks*3 + views +
          // links + pumps — same formula as the rank tiebreak, so tile and
          // ranking can never disagree. Searches are intent, not engagement.
          const kind = e.metricKind;
          board = board.map((p) =>
            p.id === e.projectId
              ? {
                  ...p,
                  views: (p.views ?? 0) + (kind === "view" ? n : 0),
                  linkClicks: (p.linkClicks ?? 0) + (kind === "link" ? n : 0),
                  pumpOpens: (p.pumpOpens ?? 0) + (kind === "pump" ? n : 0),
                  searches: (p.searches ?? 0) + (kind === "search" ? n : 0),
                  engagements:
                    (p.engagements ?? 0) + (kind === "view" || kind === "search" ? 0 : n),
                }
              : p
          );
          mutated = true;
          // Views stay counter-only (too high-volume); every other interaction
          // is ticker-worthy.
          if (kind && kind !== "view") emitTicker(e, ticker);
          break;
        }
        case "submit": {
          // listing receipts bubble app-wide; no board fold — the new
          // project arrives via the snapshot bump (App handles the event too)
          emitTicker(e, ticker);
          break;
        }
        case "overtake": {
          banners.push({
            id: e.id,
            text: `${nameOf(e.projectId ?? "")} → #${e.to}. it's happening.`,
          });
          break;
        }
        default:
          break;
      }
    }

    return {
      board: mutated ? board : board.slice(),
      stats: computeStats(),
      ticker,
      banners,
      chartTicks: [...chartTicks],
    };
  }

  function snapshot(projects: RankedProject[]): FoldResult {
    board = resort(projects.map((p, i) => ({ ...p, rank: i + 1 })));
    return { board, stats: computeStats(), ticker: [], banners: [], chartTicks: [] };
  }

  function replay(events: LiveEvent[]): FoldResult {
    // History seed for the layout tickers. Counters stay untouched; the
    // board/stats references go back identity-intact so the bridge's React
    // commits bail out.
    return { board, stats: computeStats(), ticker: tickerOnly(events), banners: [], chartTicks: [] };
  }

  return { fold, snapshot, replay };
}

/** Job map — the single source of truth for `compute.run` typing. */
export interface ComputeJobs {
  "board:snapshot": { payload: RankedProject[]; result: FoldResult };
  "board:fold": { payload: LiveEvent[]; result: FoldResult };
  "board:replay": { payload: LiveEvent[]; result: FoldResult };
  /** FastQuery write-coalescer: change-detection hash for a cache value */
  "util:hash": { payload: unknown; result: number };
}

export type ComputeJobKind = keyof ComputeJobs;

/** FNV-1a 32-bit over JSON — change detection for cache writes. Values are
 *  structured-clone-safe (postMessage contract), so JSON is lossless here. */
function hashValue(v: unknown): number {
  let h = 0x811c9dc5;
  const s = JSON.stringify(v) ?? "";
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// ── host-side dispatcher (same code inside the worker AND on main) ─────────

const state = createBoardEngineState();

/** Registry backend: maps kind → result. Used by compute.worker verbatim. */
export async function runComputeJob(
  kind: ComputeJobKind,
  payload: unknown
): Promise<unknown> {
  switch (kind) {
    case "board:snapshot":
      return state.snapshot(payload as RankedProject[]);
    case "board:fold":
      return state.fold(payload as LiveEvent[]);
    case "board:replay":
      return state.replay(payload as LiveEvent[]);
    case "util:hash":
      return hashValue(payload);
    default: {
      const never: never = kind;
      throw new Error(`compute job not registered: ${String(never)}`);
    }
  }
}
