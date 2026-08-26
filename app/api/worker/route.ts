import { call, rpc } from "@/lib/supabase";
import { rateLimit, clientIp } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/**
 * Janitor (Vercel cron hits GET daily on Hobby — see vercel.json). Expires
 * transient state and prunes the feed. Idempotent; safe to hammer.
 * If WORKER_SECRET is set, manual POSTs must send
 * `Authorization: Bearer <secret>`; the cron GET path stays open because
 * the work has no side effects beyond deleting stale rows.
 */
async function run(): Promise<Response> {
  const purged = await rpc<{ events: number }>("purge_expired");
  let authDebug = false;
  try {
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    await call(`auth_debug?ts=lt.${cutoff}`, { method: "DELETE" });
    authDebug = true;
  } catch (err) {
    console.error("[worker] auth_debug purge", err);
  }
  return Response.json(
    { ok: true, purged, authDebug, ts: Date.now() },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function GET(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit("worker", ip, 30, 60))) {
    return Response.json({ error: "slow down" }, { status: 429 });
  }
  return run().catch((err) => {
    console.error("[worker]", err);
    return Response.json({ error: "worker failed" }, { status: 500 });
  });
}

export async function POST(req: Request) {
  const secret = process.env.WORKER_SECRET;
  if (secret) {
    const auth = req.headers.get("authorization") ?? "";
    if (auth !== `Bearer ${secret}`) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }
  }
  return run().catch((err) => {
    console.error("[worker]", err);
    return Response.json({ error: "worker failed" }, { status: 500 });
  });
}
