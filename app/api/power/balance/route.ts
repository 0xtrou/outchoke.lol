import { rateLimit, clientIp } from "@/lib/ratelimit";
import { sessionFromCookieHeader } from "@/lib/session";
import { walletFor } from "@/lib/wallet";

export const dynamic = "force-dynamic";

/** Wallet state for the signed-in account. Fail-closed: no session, no numbers. */
export async function GET(req: Request) {
  const session = sessionFromCookieHeader(req.headers.get("cookie"));
  if (!session) {
    return Response.json({ error: "sign in" }, { status: 401 });
  }
  if (!(await rateLimit("wallet", clientIp(req), 60, 60))) {
    return Response.json({ error: "slow down" }, { status: 429 });
  }
  try {
    return Response.json(await walletFor(session.sub), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[power:balance]", err);
    return Response.json({ error: "balance lookup failed" }, { status: 500 });
  }
}
