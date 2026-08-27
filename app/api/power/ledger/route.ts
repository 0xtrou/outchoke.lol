import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { sessionFromCookieHeader } from "@/lib/session";
import { toPower } from "@/lib/power";

export const dynamic = "force-dynamic";

const PAGE_MAX = 100;

/** Own-ledger history: credits and spends, newest first, with flow filter
 *  (all|in|out) and full-text search (project / message / size / kind / rid).
 *  Session-scoped — you can only ever read YOUR rows. */
export async function GET(req: Request) {
  const session = sessionFromCookieHeader(req.headers.get("cookie"));
  if (!session) {
    return Response.json({ error: "sign in" }, { status: 401 });
  }
  if (!(await rateLimit("ledger", clientIp(req), 60, 60))) {
    return Response.json({ error: "slow down" }, { status: 429 });
  }
  const url = new URL(req.url);
  const page = Math.max(1, Math.round(Number(url.searchParams.get("page") ?? 1)) || 1);
  const perRaw = Math.round(Number(url.searchParams.get("per") ?? 20)) || 20;
  const per = Math.min(Math.max(perRaw, 1), PAGE_MAX);
  const flowParam = url.searchParams.get("flow") ?? "all";
  const flow = flowParam === "in" || flowParam === "out" ? flowParam : "all";
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 64).replace(/[%_]/g, "");
  try {
    const { rows, total } = await store.powerLedger(session.sub, page, per, flow, q);
    return Response.json(
      {
        total,
        page,
        per,
        pages: Math.max(1, Math.ceil(total / per)),
        rows: rows.map((r) => ({
          ...r,
          power: toPower(r.powerStored),
        })),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[power:ledger]", err);
    return Response.json({ error: "ledger lookup failed" }, { status: 500 });
  }
}
