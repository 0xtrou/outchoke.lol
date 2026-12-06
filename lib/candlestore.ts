/**
 * OHLCV candles — BI edition. Reads ONLY the chart_buckets projection
 * (folded by the receipts insert trigger, migrations/0001_init.sql); the
 * ledger is never scanned at read time. Assembly is O(buckets-in-view). Fail-open: on any
 * error serve last-good memo, then stale, then empty — never a 500.
 */

import { all } from "./db/d1";
import { buildRatioCandles, type Candle } from "./candles";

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

interface BucketRow {
  bucket: number;
  s: number;
  n: number;
}

async function readBuckets(
  project: string,
  series: "usd" | "taps",
  tf: number
): Promise<BucketRow[]> {
  return project === "system"
    ? all<BucketRow>(
        `SELECT bucket, SUM(s) AS s, SUM(n) AS n FROM chart_buckets
         WHERE tf = ? AND series = ? GROUP BY bucket ORDER BY bucket ASC`,
        tf,
        series
      )
    : all<BucketRow>(
        `SELECT bucket, s, n FROM chart_buckets
         WHERE tf = ? AND series = ? AND project_id = ? ORDER BY bucket ASC`,
        tf,
        series,
        project
      );
}

export async function computeCandles(
  project: string,
  metric: CandleMetric,
  tf: number
): Promise<Candle[]> {
  if (metric === "ppc") {
    // outchoke power walk over bucket-granular points — cumulative pumped vs
    // cumulative chokes, identical algorithm to the event-level original.
    const [usd, taps] = await Promise.all([
      readBuckets(project, "usd", tf),
      readBuckets(project, "taps", tf),
    ]);
    return buildRatioCandles(
      usd.map((b) => ({ t: b.bucket * 1000, c: b.s })),
      // choke MASS lives in s (Σ payload.n); n is just receipt row count —
      // bulk-n seed receipts made n ≠ s and silently broke the ratio.
      taps.map((b) => ({ t: b.bucket * 1000, c: b.s })),
      tf
    );
  }
  const rows = await readBuckets(project, metric === "taps" ? "taps" : "usd", tf);
  // Buckets already speak the display unit: the 'usd' series folds stored
  // POWER ÷ 10 at insert time, taps rows are choke counts.
  return rows.map((b) => ({
    open: b.s,
    high: b.s,
    low: b.s,
    close: b.s,
    volume: b.n,
    timestamp: b.bucket * 1000,
  }));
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
