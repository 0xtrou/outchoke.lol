/**
 * OHLCV candles, Postgres edition. History comes from the receipts ledger
 * (chart_history RPC — real traffic only); computed candles memoize
 * per-instance with a short TTL. Reads fail open: on any error the last
 * good memo serves, then stale-while-error, never a 500.
 */

import { rpc } from "./supabase";
import { buildCandles, buildRatioCandles, type Candle } from "./candles";

export const OHLCV_TFS = [60, 900, 3600, 86400] as const;
export type CandleMetric = "usd" | "taps" | "ppc";

const MEMO_TTL_MS = 30_000;
const STALE_MAX_MS = 10 * 60_000;

interface Memo {
  at: number;
  candles: Candle[];
}

const memo = new Map<string, Memo>();
const inflight = new Map<string, Promise<Candle[]>>();

function memoKey(project: string, metric: CandleMetric, tf: number): string {
  return `${project}:${metric}:${tf}`;
}

interface ChartHistory {
  votes: { t: number; c: number }[];
  taps: { t: number; n: number }[];
}

async function fetchHistory(project: string): Promise<ChartHistory> {
  if (project === "system") {
    return rpc<ChartHistory>("chart_history_system");
  }
  return rpc<ChartHistory>("chart_history", { p_project: project });
}

export async function computeCandles(
  project: string,
  metric: CandleMetric,
  tf: number
): Promise<Candle[]> {
  const { votes, taps } = await fetchHistory(project);
  if (metric === "ppc") return buildRatioCandles(votes, taps.map((t) => ({ t: t.t, c: t.n })), tf);
  if (metric === "usd") return buildCandles(votes, tf);
  return buildCandles(taps.map((t) => ({ t: t.t, c: t.n })), tf);
}

export async function getCandles(
  project: string,
  metric: CandleMetric,
  tf: number
): Promise<Candle[]> {
  const key = memoKey(project, metric, tf);
  const hit = memo.get(key);
  const now = Date.now();
  if (hit && now - hit.at < MEMO_TTL_MS) return hit.candles;

  const pending = inflight.get(key);
  if (pending) return pending;

  const job = computeCandles(project, metric, tf)
    .then((candles) => {
      memo.set(key, { at: Date.now(), candles });
      return candles;
    })
    .catch((err) => {
      console.error("[candles] compute failed", key, err);
      if (hit && now - hit.at < STALE_MAX_MS) return hit.candles;
      return [] as Candle[];
    })
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, job);
  return job;
}
