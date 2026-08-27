import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { sessionFromCookieHeader } from "@/lib/session";
import { SIGNUP_CLAIM_POWER, toPower } from "@/lib/power";

export const dynamic = "force-dynamic";

/**
 * Claim the welcome power. One per account, forever (server-side unique
 * index). Claimable anytime — never expires, never auto-granted.
 */
export async function POST(req: Request) {
  const session = sessionFromCookieHeader(req.headers.get("cookie"));
  if (!session) {
    return Response.json({ error: "sign in to claim", code: "login" }, { status: 401 });
  }
  if (!(await rateLimit("claim", clientIp(req), 10, 60))) {
    return Response.json({ error: "slow down" }, { status: 429 });
  }
  try {
    const res = await store.claimSignupPower(session.sub);
    if (!res.ok && res.code !== "dup") {
      return Response.json({ error: "claim rejected" }, { status: 400 });
    }
    const w = await store.powerWallet(session.sub);
    return Response.json({
      ok: res.ok,
      alreadyClaimed: res.code === "dup",
      granted: res.ok ? SIGNUP_CLAIM_POWER : 0,
      power: toPower(w.power),
      rid: res.rid,
    });
  } catch (err) {
    console.error("[power:claim]", err);
    return Response.json({ error: "claim failed. try again." }, { status: 500 });
  }
}
