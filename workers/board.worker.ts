/// <reference lib="webworker" />
/**
 * Board fold engine — runs OFF the main thread. All heavy compute for live
 * events lives here: total math, re-ranking (FLIP-friendly identity
 * preservation), engagement/views accumulation, ticker text building, and
 * system stats folding. The main thread only dispatches FX and commits the
 * worker's result into React state.
 */

import type { LiveEvent, RankedProject } from "../lib/types";
import { tickerEntryFrom } from "../lib/tickerText";
import { cleanLegacyDonor } from "../lib/anon";

export interface BoardStats {
  totalViews: number;
  ppc: number;
}

export interface TickerEntryOut {
  id: string;
  text: string;
  hot: boolean;
  projectId: string;
  rid?: number;
  receiptKind?: "vote" | "choke";
  ts?: number;
}

export interface BannerOut {
  id: string;
  text: string;
}

interface FoldResult {
  board: RankedProject[];
  stats: BoardStats | null;
  ticker: TickerEntryOut[];
  banners: BannerOut[];
  chartTicks: string[];
}

let board: RankedProject[] = [];

function score(p: RankedProject): number {
  return (p.clicks ?? 0) * 3 + (p.views ?? 0) + (p.linkClicks ?? 0) + (p.pumpOpens ?? 0);
}

/** Mirrors board(): usd desc, weighted engagement desc, created asc. */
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
  return { totalViews: views, ppc: cents / Math.max(chokes, 1) / 100 };
}

function nameOf(projectId: string): string {
  return board.find((p) => p.id === projectId)?.name ?? "it";
}

/** Fold one batch of events → new board + derived output. */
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
        const entry = tickerEntryFrom(e, nameOf);
        if (entry) ticker.push(entry);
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
        const entry = tickerEntryFrom(e, nameOf);
        if (entry) ticker.push(entry);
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
        // Score itself is derived at render from clicks*3 + views + links +
        // pumps — same formula as the rank tiebreak, so tile and ranking can
        // never disagree. Searches are intent, not engagement.
        const kind = e.metricKind;
        board = board.map((p) =>
          p.id === e.projectId
            ? {
                ...p,
                views: (p.views ?? 0) + (kind === "view" ? n : 0),
                linkClicks: (p.linkClicks ?? 0) + (kind === "link" ? n : 0),
                pumpOpens: (p.pumpOpens ?? 0) + (kind === "pump" ? n : 0),
                searches: (p.searches ?? 0) + (kind === "search" ? n : 0),
                engagements: (p.engagements ?? 0) + (kind === "view" || kind === "search" ? 0 : n),
              }
            : p
        );
        mutated = true;
        // Views stay counter-only (too high-volume); every other interaction
        // is ticker-worthy.
        if (kind && kind !== "view") {
          const entry = tickerEntryFrom(e, nameOf);
          if (entry) ticker.push(entry);
        }
        break;
      }
      case "overtake": {
        banners.push({ id: e.id, text: `${nameOf(e.projectId ?? "")} → #${e.to}. it's happening.` });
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

self.onmessage = (ev: MessageEvent) => {
  const msg = ev.data as
    | { t: "snapshot"; projects: RankedProject[] }
    | { t: "events"; events: LiveEvent[] };

  if (msg.t === "snapshot") {
    board = resort(msg.projects.map((p, i) => ({ ...p, rank: i + 1 })));
    const stats = computeStats();
    (self as unknown as Worker).postMessage({
      board,
      stats,
      ticker: [],
      banners: [],
      chartTicks: [],
    } satisfies FoldResult);
    return;
  }
  if (msg.t === "events") {
    (self as unknown as Worker).postMessage(fold(msg.events));
  }
};
