/**
 * OHLCV power candles from raw event points.
 *
 * "Power" is the cumulative ratio (total pumped / total taps) — the
 * chart literally shows the pump. open/close = cumulative at bucket
 * boundaries, high/low = intra-bucket extremes after each event, volume =
 * the metric added inside the bucket.
 */

export interface Candle {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/**
 * Forward-fill volume: buckets with no events (or choke-only buckets, which
 * carry no amount) emit volume 0 — flat/missing bars in the volume pane. Carry
 * the last known volume forward so the pane reads continuous. Leading zeros
 * before the first real volume stay zero (there is nothing to carry).
 */
function fillVolume(candles: Candle[]): Candle[] {
  let last = 0;
  for (const c of candles) {
    if (c.volume > 0) last = c.volume;
    else if (last > 0) c.volume = last;
  }
  return candles;
}

export function buildCandles(points: { t: number; c: number }[], tfSec: number, max = 160): Candle[] {
  if (!points.length) return [];
  const tfMs = tfSec * 1000;
  const sorted = [...points].sort((a, b) => a.t - b.t);

  let firstBucket = Math.floor(sorted[0].t / tfMs);
  const lastBucket = Math.floor(sorted[sorted.length - 1].t / tfMs);
  // Trim leading buckets so we never emit more than `max` candles.
  if (lastBucket - firstBucket + 1 > max) firstBucket = lastBucket - (max - 1);

  const candles: Candle[] = [];
  let total = 0;
  let i = 0;

  // Skip points older than the window start (they only raise the baseline).
  while (i < sorted.length && Math.floor(sorted[i].t / tfMs) < firstBucket) {
    total += sorted[i].c;
    i++;
  }

  for (let bucket = firstBucket; bucket <= lastBucket; bucket++) {
    const open = total;
    let high = total;
    let low = total;
    let volume = 0;
    while (i < sorted.length && Math.floor(sorted[i].t / tfMs) === bucket) {
      total += sorted[i].c;
      volume += sorted[i].c;
      if (total > high) high = total;
      if (total < low) low = total;
      i++;
    }
    candles.push({
      timestamp: bucket * tfMs,
      open,
      high,
      low,
      close: total,
      volume,
    });
  }

  return fillVolume(candles);
}

/**
 * outchoke power candles ("pump efficiency"): ratio of total pumped to
 * cumulative taps, walked event by event. Votes push the ratio up, tap
 * bursts push it down — real two-direction price action, not a staircase.
 * Volume = amount added in the bucket.
 *
 * Vote points arrive ALREADY in POWER — chart_buckets 'usd' folds
 * stored/10 at aggregation time (migration 20260829000003) — so the ratio
 * is PWR/choke with no further conversion. The old /100 here was the
 * legacy-USD leftover and read every candle 100x small (380 → 3.8).
 */
export function buildRatioCandles(
  votes: { t: number; c: number }[],
  taps: { t: number; c: number }[],
  tfSec: number,
  max = 160
): Candle[] {
  const evs = [
    ...votes.map((v) => ({ t: v.t, pwr: v.c, n: 0 })),
    ...taps.map((tp) => ({ t: tp.t, pwr: 0, n: tp.c })),
  ].sort((a, b) => a.t - b.t);
  if (!evs.length) return [];

  const tfMs = tfSec * 1000;
  let firstBucket = Math.floor(evs[0].t / tfMs);
  const lastBucket = Math.floor(evs[evs.length - 1].t / tfMs);
  if (lastBucket - firstBucket + 1 > max) firstBucket = lastBucket - (max - 1);

  let cumPwr = 0;
  let cumTaps = 0;
  let i = 0;
  const ratio = () => cumPwr / Math.max(cumTaps, 1); // PWR per choke

  while (i < evs.length && Math.floor(evs[i].t / tfMs) < firstBucket) {
    cumPwr += evs[i].pwr;
    cumTaps += evs[i].n;
    i++;
  }

  const out: Candle[] = [];
  for (let bucket = firstBucket; bucket <= lastBucket; bucket++) {
    const open = ratio();
    let high = open;
    let low = open;
    let volume = 0;
    while (i < evs.length && Math.floor(evs[i].t / tfMs) === bucket) {
      cumPwr += evs[i].pwr;
      cumTaps += evs[i].n;
      volume += evs[i].pwr;
      const r = ratio();
      if (r > high) high = r;
      if (r < low) low = r;
      i++;
    }
    out.push({ timestamp: bucket * tfMs, open, high, low, close: ratio(), volume });
  }
  return fillVolume(out);
}
