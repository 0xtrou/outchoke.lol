import { store } from "@/lib/store";
import { redisEnabled } from "@/lib/redis";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { buildCandles, buildRatioCandles } from "@/lib/candles";

export const dynamic = "force-dynamic";

const TIMEFRAMES = new Set([60, 900, 3600, 86400]); // 1m 15m 1h 1d

// ── Burst protection (per serverless instance) ─────────────────────────────
// Keyed micro-cache (30s, matching the CDN s-maxage) + single-flight +
// stale-on-error. The active chart refetches on live ticks (throttled to
// ~4/s client-side), so a hype burst must not multiply storage reads.
const TTL_MS = 30_000;
const MAX_ENTRIES = 256;

type Metric = "usd" | "taps" | "ppc";

const cache = new Map<string, { body: string; at: number }>();
const inflight = new Map<string, Promise<string>>();

async function loadCandles(project: string, metric: Metric, tf: number): Promise<string> {
  let candles;
  if (project === "system") {
    // OUTDOOR INDEX — aggregate $-per-tap across every project.
    const { votes, taps } = await store.readSystemLogs();
    candles = buildRatioCandles(votes, taps, tf);
  } else if (metric === "ppc") {
    // $ per tap — two-direction price action from votes vs taps.
    const [votes, taps] = await Promise.all([
      store.readVoteLog(project),
      store.readTapLog(project),
    ]);
    candles = buildRatioCandles(votes, taps, tf);
  } else {
    const points = metric === "taps" ? await store.readTapLog(project) : await store.readVoteLog(project);
    // USD candles read nicer in dollars than cents.
    const scaled = metric === "usd" ? points.map((p) => ({ ...p, c: p.c / 100 })) : points;
    candles = buildCandles(scaled, tf);
  }
  return JSON.stringify({ metric, tf, candles, ts: Date.now() });
}

function respond(body: string): Response {
  return new Response(body, {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": redisEnabled
        ? "public, s-maxage=30, stale-while-revalidate=60"
        : "no-store",
    },
  });
}

export async function GET(req: Request) {
  const ip = clientIp(req);
  // Read route: generous. A watched chart legitimately refetches a few times
  // per second during a burst (writes like checkout/submit keep tight limits).
  if (!(await rateLimit("candles", ip, 300, 60))) {
    return Response.json({ error: "too many chart looks" }, { status: 429 });
  }
  const url = new URL(req.url);
  const project = url.searchParams.get("project") ?? "";
  const metricParam = url.searchParams.get("metric") ?? "ppc";
  const metric: Metric = metricParam === "usd" || metricParam === "taps" ? metricParam : "ppc";
  const tf = Number(url.searchParams.get("tf") ?? 900);
  if (!project || typeof project !== "string") {
    return Response.json({ error: "bad project" }, { status: 400 });
  }
  if (!TIMEFRAMES.has(tf)) {
    return Response.json({ error: "bad timeframe" }, { status: 400 });
  }
  const key = `${project}|${metric}|${tf}`;

  try {
    if (project !== "system" && !(await store.projectExists(project))) {
      return Response.json({ error: "unknown project" }, { status: 404 });
    }

    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < TTL_MS) return respond(hit.body);

    let pending = inflight.get(key);
    if (!pending) {
      pending = loadCandles(project, metric, tf)
        .then((body) => {
          cache.set(key, { body, at: Date.now() });
          if (cache.size > MAX_ENTRIES) {
            // Map iterates in insertion order — drop the oldest entry.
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
    console.error("[candles]", err);
    const stale = cache.get(key);
    if (stale) {
      console.warn("[candles] storage unavailable — serving stale candles");
      return respond(stale.body);
    }
    return Response.json({ error: "chart unavailable" }, { status: 500 });
  }
}
