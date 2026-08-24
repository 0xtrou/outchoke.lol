/**
 * OHLCV candle store — the chart-side worker pipeline. Writes (votes,
 * chokes) mark symbols dirty; the /api/worker pre-builds every dirty
 * symbol × timeframe into a short-lived Redis cache so chart reads are
 * pure cache hits. /api/ohlcv serves cache-first and computes on miss
 * (fail-open — a cache miss never 500s a chart).
 */

import { cmd, pipeline, redisEnabled } from "./redis";
import { buildCandles, buildRatioCandles, type Candle } from "./candles";
import { store } from "./store";

export const OHLCV_TFS = [60, 900, 3600, 86400] as const;
export type CandleMetric = "usd" | "taps" | "ppc";

const DIRTY_KEY = "cx:dirty";
const CACHE_TTL_SEC = 90;
const MAX_TARGETS = 120;

function cacheKey(project: string, metric: CandleMetric, tf: number): string {
  return `cx:${project}:${metric}:${tf}`;
}

export async function computeCandles(
  project: string,
  metric: CandleMetric,
  tf: number
): Promise<Candle[]> {
  if (project === "system") {
    const { votes, taps } = await store.readSystemLogs();
    return buildRatioCandles(votes, taps, tf);
  }
  if (metric === "ppc") {
    const [votes, taps] = await Promise.all([
      store.readVoteLog(project),
      store.readTapLog(project),
    ]);
    return buildRatioCandles(votes, taps, tf);
  }
  const points = metric === "taps" ? await store.readTapLog(project) : await store.readVoteLog(project);
  const scaled = metric === "usd" ? points.map((p) => ({ ...p, c: p.c / 100 })) : points;
  return buildCandles(scaled, tf);
}

/** Vote/choke write path: flag the affected symbols for pre-build. */
export async function markCandlesDirty(projectId: string): Promise<void> {
  if (!redisEnabled) return;
  await pipeline([
    ["SADD", DIRTY_KEY, projectId, "system"],
  ]).catch(() => {});
}

/** Cache-first read with compute-on-miss backfill. */
export async function getCandles(
  project: string,
  metric: CandleMetric,
  tf: number
): Promise<Candle[]> {
  if (redisEnabled) {
    try {
      const raw = (await cmd(["GET", cacheKey(project, metric, tf)])) as string | null;
      if (raw) return JSON.parse(raw) as Candle[];
    } catch {
      /* fall through to compute */
    }
  }
  const candles = await computeCandles(project, metric, tf);
  if (redisEnabled) {
    cmd(["SET", cacheKey(project, metric, tf), JSON.stringify(candles), "EX", String(CACHE_TTL_SEC)]).catch(
      () => {}
    );
  }
  return candles;
}

/**
 * Worker: rebuild every dirty symbol × timeframe into the cache. The board
 * only charts $/choke, so pre-build that; other metrics compute on demand.
 */
export async function rebuildDirtyCandles(): Promise<{ rebuilt: number; targets: number }> {
  if (!redisEnabled) return { rebuilt: 0, targets: 0 };
  const dirty = ((await cmd(["SMEMBERS", DIRTY_KEY])) as string[]) ?? [];
  if (!dirty.length) return { rebuilt: 0, targets: 0 };
  const targets = dirty.slice(0, MAX_TARGETS);
  await cmd(["DEL", DIRTY_KEY]).catch(() => {});

  let rebuilt = 0;
  const batch: string[][] = [];
  for (const target of targets) {
    for (const tf of OHLCV_TFS) {
      try {
        const candles = await computeCandles(target, "ppc", tf);
        batch.push([
          "SET",
          cacheKey(target, "ppc", tf),
          JSON.stringify(candles),
          "EX",
          String(CACHE_TTL_SEC),
        ]);
        rebuilt += 1;
      } catch {
        /* one symbol failing must not kill the sweep */
      }
    }
  }
  if (batch.length) await pipeline(batch).catch(() => {});
  return { rebuilt, targets: targets.length };
}
