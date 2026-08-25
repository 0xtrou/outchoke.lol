import { store } from "@/lib/store";
import { rebuildDirtyCandles } from "@/lib/candlestore";
import { redisEnabled } from "@/lib/redis";
import { polarEnabled } from "@/lib/polar";
import { SEED, seedEnabled } from "@/lib/seed";

export const dynamic = "force-dynamic";

// ── Burst protection (per serverless instance) ─────────────────────────────
// Concurrent board reads are coalesced into one storage round-trip
// (single-flight) and micro-cached for 3s. If storage throws we serve the
// last-known-good board (fail-open) — and even on a cold failure we still
// return the seed board instead of a 500, so the client can never get stuck
// on the loading skeleton forever. Across instances the CDN (s-maxage=10)
// absorbs the rest.
// NOTE: worker threads don't exist on Vercel serverless — single-flight +
// Upstash pipeline batching is the right concurrency tool here.
const SNAPSHOT_TTL_MS = 3000;

interface BoardSnapshot {
  body: string;
  cacheControl: string;
  at: number;
}

let snapshot: BoardSnapshot | null = null;
let inflight: Promise<BoardSnapshot> | null = null;
let lastSweepAt = 0;
const SWEEP_EVERY_MS = 300_000;

// Hobby cron runs daily — keep receipts-reconciliation + candle prebuild
// fresh by sweeping opportunistically on board reads (throttled, in the
// background; never blocks the response).
function sweepInBackground() {
  const now = Date.now();
  if (now - lastSweepAt < SWEEP_EVERY_MS) return;
  lastSweepAt = now;
  void store.reconcileFromReceipts().catch(() => {});
  void rebuildDirtyCandles().catch(() => {});
}

function seedBoard(reason: string): BoardSnapshot {
  console.warn(`[projects] ${reason} — serving ${seedEnabled ? "seed" : "empty (SEED_GENERATOR=false)"} board`);
  const projects = SEED.map((s, i) => ({
    ...s.project,
    ...s.totals,
    engagements: s.totals.votes + s.totals.clicks,
    rank: i + 1,
  }));
  return {
    body: JSON.stringify({ projects, demo: true, demoPay: !polarEnabled, ts: Date.now() }),
    cacheControl: "no-store",
    at: Date.now(),
  };
}

async function loadBoard(): Promise<BoardSnapshot> {
  await store.ensureInit();
  const projects = await store.listProjects();
  if (!projects.length) return seedBoard("empty board");
  // Real storage: let the CDN absorb burst traffic (10s fresh, 30s stale).
  // Demo mode: always fresh (in-memory, single instance).
  const cacheControl = redisEnabled
    ? "public, s-maxage=10, stale-while-revalidate=30"
    : "no-store";
  return {
    body: JSON.stringify({
      projects,
      demo: store.demo,
      demoPay: !polarEnabled,
      ts: Date.now(),
    }),
    cacheControl,
    at: Date.now(),
  };
}

function respond(s: BoardSnapshot): Response {
  return new Response(s.body, {
    headers: { "Content-Type": "application/json", "Cache-Control": s.cacheControl },
  });
}

export async function GET() {
  try {
    if (snapshot && Date.now() - snapshot.at < SNAPSHOT_TTL_MS) return respond(snapshot);
    sweepInBackground();
    if (!inflight) {
      inflight = loadBoard()
        .then((s) => {
          snapshot = s;
          return s;
        })
        .finally(() => {
          inflight = null;
        });
    }
    return respond(await inflight);
  } catch (err) {
    console.error("[projects]", err);
    if (snapshot) {
      console.warn("[projects] storage unavailable — serving last-known-good board");
      return respond(snapshot);
    }
    // Cold failure: seed board beats a 500 — the feed must always render.
    return respond(seedBoard("storage unavailable"));
  }
}
