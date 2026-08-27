import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { sessionFromCookieHeader } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Session-owned account history slice: every pump/choke/listing receipt
 *  minted by the signed-in identity (anon rows included), newest first.
 *  Whitelist projection only — no checkout ids, proofs, emails. */
export async function GET(req: Request) {
  const session = sessionFromCookieHeader(req.headers.get("cookie"));
  if (!session) {
    return Response.json({ error: "sign in" }, { status: 401 });
  }
  if (!(await rateLimit("account-history", clientIp(req), 60, 60))) {
    return Response.json({ error: "slow down" }, { status: 429 });
  }
  const url = new URL(req.url);
  const page = Math.max(1, Math.round(Number(url.searchParams.get("page") ?? 1)) || 1);
  const perRaw = Math.round(Number(url.searchParams.get("per") ?? 20)) || 20;
  const per = Math.min(Math.max(perRaw, 1), 50);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 64).replace(/[%_]/g, "");
  try {
    const data = await store.accountReceipts(session.sub, page, per, q);
    return Response.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[account-history]", err);
    return Response.json({ total: 0, pages: 1, page: 1, rows: [] });
  }
}
