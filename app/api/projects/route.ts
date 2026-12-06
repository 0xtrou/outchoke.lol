import { store } from "@/lib/store";
import { SEED } from "@/lib/seed";

// ISR edge cache: Vercel strips Cache-Control s-maxage from force-dynamic
// routes, so the CDN shield must come from revalidate instead. 10s matches
// the board's documented freshness budget.
// D1 is only reachable per request (never at build): render on demand.
export const dynamic = "force-dynamic";

// ── Burst protection (per serverless instance) ─────────────────────────────
// Concurrent board reads are coalesced into one storage round-trip
// (single-flight) and micro-cached for 3s. If storage throws we serve the
// last-known-good board (fail-open) — and even on a cold failure we still
// return the seed board instead of a 500, so the client can never get stuck
// on the loading skeleton forever. Across instances the CDN (s-maxage=10)
// absorbs the rest.
const SNAPSHOT_TTL_MS = 3000;

interface BoardSnapshot {
  body: string;
  cacheControl: string;
  at: number;
}

let snapshot: BoardSnapshot | null = null;
let inflight: Promise<BoardSnapshot> | null = null;

function seedBoard(reason: string): BoardSnapshot {
  console.warn(`[projects] ${reason} — serving seed board`);
  const projects = SEED.map((s, i) => ({
    ...s.project,
    ...s.totals,
    engagements: s.totals.votes + s.totals.clicks,
    rank: i + 1,
  }));
  return {
    body: JSON.stringify({ projects, viewers: 0, lastEventId: 0, ts: Date.now() }),
    cacheControl: "no-store",
    at: Date.now(),
  };
}

async function loadBoard(): Promise<BoardSnapshot> {
  const [projects, lastEventId] = await Promise.all([
    store.listProjects(),
    store.latestEventId().catch(() => 0),
  ]);
  // empty board is REAL data post-purge — only a thrown fetch falls back to SEED
  return {
    body: JSON.stringify({
      projects,
      viewers: 0,
      lastEventId,
      ts: Date.now(),
    }),
    cacheControl: "public, s-maxage=10, stale-while-revalidate=30",
    at: Date.now(),
  };
}

function respond(s: BoardSnapshot): Response {
  return new Response(s.body, {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": s.cacheControl,
      // Clients self-invalidate when this changes — kills stale-bundle tabs
      // after deploys (the board fold code lives client-side).
      "x-deploy-id": process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.DEPLOY_ID ?? "local",
    },
  });
}

export async function GET() {
  try {
    if (snapshot && Date.now() - snapshot.at < SNAPSHOT_TTL_MS) return respond(snapshot);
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
    return respond(seedBoard("storage unavailable"));
  }
}
