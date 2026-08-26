import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { OHLCV_TFS, getCandles, type CandleMetric } from "@/lib/candlestore";

export const dynamic = "force-dynamic";

/**
 * Standard OHLCV endpoint — adapts 1:1 to klinecharts' data loader:
 *
 *   GET /api/ohlcv?project=outbit.lol&metric=ppc&tf=900
 *   → { symbol, interval, candles: [{ timestamp, open, high, low, close, volume }] }
 *
 * Serves the worker-pre-built cache first; computes + backfills on miss.
 * `project=system` = the OUTCHOKE INDEX aggregate.
 */

const TIMEFRAMES = new Set<number>(OHLCV_TFS);

// Instance-level burst protection (mirrors CDN s-maxage): micro-cache +
// single-flight, so a live chart's throttled refetches never stampede origin.
const TTL_MS = 30_000;
const MAX_ENTRIES = 256;
const cache = new Map<string, { body: string; at: number }>();
const inflight = new Map<string, Promise<string>>();

function respond(body: string): Response {
  return new Response(body, {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
    },
  });
}

export async function GET(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit("ohlcv", ip, 300, 60))) {
    return Response.json({ error: "too many chart looks" }, { status: 429 });
  }
  const url = new URL(req.url);
  const project = url.searchParams.get("project") ?? url.searchParams.get("symbol") ?? "";
  const metricParam = url.searchParams.get("metric") ?? "ppc";
  const metric: CandleMetric =
    metricParam === "usd" || metricParam === "taps" ? metricParam : "ppc";
  const tf = Number(url.searchParams.get("tf") ?? url.searchParams.get("interval") ?? 900);
  if (!project) return Response.json({ error: "bad project" }, { status: 400 });
  if (!TIMEFRAMES.has(tf)) return Response.json({ error: "bad timeframe" }, { status: 400 });

  const key = `${project}|${metric}|${tf}`;

  // Fresh instance-cache hit short-circuits BEFORE the rate limiter and the
  // projectExists lookup — warm-chart polling costs zero DB round-trips.
  // The limiter still guards every origin-compute path below.
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return respond(hit.body);

  try {
    const ip = clientIp(req);
    if (!(await rateLimit("ohlcv", ip, 300, 60))) {
      return Response.json({ error: "too many chart looks" }, { status: 429 });
    }
    const url = new URL(req.url);
    if (project !== "system" && !(await store.projectExists(project))) {
      return Response.json({ error: "unknown project" }, { status: 404 });
    }

    let pending = inflight.get(key);
    if (!pending) {
      pending = getCandles(project, metric, tf)
        .then((candles) => {
          const body = JSON.stringify({
            symbol: `${project}:${metric}:${tf}`,
            interval: tf,
            candles,
            ts: Date.now(),
          });
          cache.set(key, { body, at: Date.now() });
          if (cache.size > MAX_ENTRIES) {
            cache.delete(cache.keys().next().value as string);
          }
          return body;
        })
        .finally(() => {
          inflight.delete(key);
        });
      inflight.set(key, pending);
    }
    return respond(await pending);
  } catch (err) {
    console.error("[ohlcv]", err);
    const stale = cache.get(key);
    if (stale) return respond(stale.body);
    return Response.json({ error: "chart unavailable" }, { status: 500 });
  }
}
