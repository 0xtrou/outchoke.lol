import { rateLimit, clientIp } from "@/lib/ratelimit";
import { sessionFromCookieHeader } from "@/lib/session";
import { authStore } from "@/lib/db/auth";
import { DAILY_CLAIM_POWER, claimDayKey, nextClaimResetAt } from "@/lib/power";
import { walletFor } from "@/lib/wallet";

export const dynamic = "force-dynamic";

/**
 * Claim today's free POWER. Once per account per Asia/Ho_Chi_Minh day —
 * enforced by the store's unique (day, sub) grant, so double-clicks and
 * parallel tabs can never mint twice. Missed days don't carry over.
 */
export async function POST(req: Request) {
  const session = sessionFromCookieHeader(req.headers.get("cookie"));
  if (!session) {
    return Response.json({ error: "sign in to claim", code: "login" }, { status: 401 });
  }
  const now = Date.now();
  try {
    if (!(await rateLimit("claim", clientIp(req), 10, 60))) {
      return Response.json({ error: "slow down" }, { status: 429 });
    }
    const res = await authStore.claimDaily(session.sub, claimDayKey(now), DAILY_CLAIM_POWER);
    const w = await walletFor(session.sub, now).catch(() => null);
    return Response.json(
      {
        ok: res.ok,
        alreadyClaimed: Boolean(res.dup),
        granted: res.ok ? DAILY_CLAIM_POWER : 0,
        power: w?.power ?? null,
        rid: res.rid,
        nextResetAt: nextClaimResetAt(now),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[power:claim]", err);
    return Response.json({ error: "claim failed. try again." }, { status: 500 });
  }
}
