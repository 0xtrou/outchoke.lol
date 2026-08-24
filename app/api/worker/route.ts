import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { rebuildDirtyCandles } from "@/lib/candlestore";
import { receiptCounts } from "@/lib/receipts";

export const dynamic = "force-dynamic";

/**
 * Aggregation worker (Vercel cron hits GET every minute — see vercel.json).
 *
 *  1. Fold ALL raw receipts (polar votes + IP-stamped interactions) and
 *     reconcile the public $ / vote / choke / metric totals — the counter
 *     can never drift from what was actually paid.
 *  2. Rebuild every dirty chart symbol × timeframe into the OHLCV cache.
 *
 * Idempotent and safe to hammer. If WORKER_SECRET is set, manual POSTs must
 * send `Authorization: Bearer <secret>`; the cron GET path is unauthenticated
 * because the work itself has no side effects beyond reconciliation.
 */
async function run(): Promise<Response> {
  const aggregate = await store.reconcileFromReceipts();
  const candles = await rebuildDirtyCandles();
  const receipts = await receiptCounts();
  return Response.json(
    {
      ok: true,
      aggregate,
      candles,
      receipts,
      demo: store.demo,
      ts: Date.now(),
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
