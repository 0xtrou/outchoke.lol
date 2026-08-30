import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { sessionFromCookieHeader } from "@/lib/session";
import { toPower } from "@/lib/power";

export const dynamic = "force-dynamic";

/** Post-topup truth: what did THIS checkout grant? Session-scoped — a row is
 *  returned only when it belongs to the signed-in account. Falls back to
 *  sub-based lookup (latest pack receipt) when the charge ID doesn''t match
 *  (hel.io webhook stores the transaction ID, not the charge ID). */
export async function GET(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit("topuplookup", ip, 60, 60))) {
    return Response.json({ error: "slow down" }, { status: 429 });
  }
  const session = sessionFromCookieHeader(req.headers.get("cookie"));
  if (!session) {
    return Response.json({ error: "sign in" }, { status: 401 });
  }
  const co = new URL(req.url).searchParams.get("co") ?? "";
  if (!/^[A-Za-z0-9_-]{4,80}$/.test(co)) {
    return Response.json({ error: "bad checkout id" }, { status: 400 });
  }
  try {
    // Primary: lookup by charge/transaction ID
    let pack = await store.packLookup(co);
    // Fallback: if no match, try latest pack receipt for this user (within 5 min)
    if (!pack || pack.sub !== session.sub) {
      pack = await store.packLookupSub(session.sub);
      if (pack && pack.sub !== session.sub) pack = null;
    }
    if (!pack) {
      return Response.json({ pack: null }, { headers: { "Cache-Control": "no-store" } });
    }
    return Response.json(
      { pack: { rid: pack.rid, power: toPower(pack.power), paidCents: pack.paidCents, ts: pack.ts } },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[power:topup-lookup]", err);
    return Response.json({ pack: null });
  }
}

