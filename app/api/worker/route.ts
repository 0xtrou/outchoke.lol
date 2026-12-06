import { db, nowMs } from "@/lib/db/d1";
import { rateLimit, clientIp } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/**
 * Janitor (the daily cron in worker.ts POSTs here with WORKER_SECRET).
 * Expires transient state, prunes the live feed (24h) and soft receipts
 * (90d; projections keep their totals), ages out consent evidence (180d)
 * and dead sign-in codes. Idempotent; safe to hammer.
 */
async function run(): Promise<Response> {
  const now = nowMs();
  const d = db();
  const res = await d.batch([
    d.prepare(`DELETE FROM events WHERE ts < ?`).bind(now - DAY),
    d.prepare(`DELETE FROM choke_challenges WHERE expires_at < ?`).bind(now),
    d.prepare(`DELETE FROM choke_proofs WHERE expires_at < ?`).bind(now),
    d.prepare(`DELETE FROM choke_cooldowns WHERE until < ?`).bind(now),
    d.prepare(`DELETE FROM rate_limits WHERE expires_at < ?`).bind(now),
    d.prepare(`DELETE FROM viewers WHERE last_seen < ?`).bind(now - 10 * 60_000),
    d.prepare(`DELETE FROM consent_log WHERE created_at < ?`).bind(now - 180 * DAY),
    d.prepare(`DELETE FROM auth_otp_codes WHERE expires_at < ?`).bind(now - DAY),
    d
      .prepare(`DELETE FROM receipts WHERE kind IN ('view', 'link', 'search', 'visit') AND ts < ?`)
      .bind(now - 90 * DAY),
  ]);
  const changes = (i: number) => Number(res[i]?.meta?.changes ?? 0);
  return Response.json(
    {
      ok: true,
      purged: { events: changes(0), consent_log: changes(6), otp_codes: changes(7), soft_receipts: changes(8) },
      ts: now,
    },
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
