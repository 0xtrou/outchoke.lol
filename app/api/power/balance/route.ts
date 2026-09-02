import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { sessionFromCookieHeader } from "@/lib/session";
import { toPower } from "@/lib/power";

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
    const w = await store.powerWallet(session.sub);
    return Response.json(
      { power: toPower(w.power), claimed: w.claimed },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[power:balance]", err);
    return Response.json({ error: "credit balance lookup failed" }, { status: 500 });
  }
}
