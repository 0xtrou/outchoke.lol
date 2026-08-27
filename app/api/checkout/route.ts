import { store } from "@/lib/store";
import { rateLimit, clientIp, ipHash } from "@/lib/ratelimit";
import { createCheckout, originFrom, polarEnabled, products } from "@/lib/polar";
import { sanitizeClientId, validDomain } from "@/lib/validate";
import { tierByKey } from "@/lib/tiers";
import { captchaVerify } from "@/lib/captcha";
import { WHALE_WORD } from "@/lib/tiers";
import { sessionFromCookieHeader } from "@/lib/session";
import { anonAlias } from "@/lib/donor";
import { rejectable, REJECT_HINT } from "@/lib/moderation";
import { resolvePromptText } from "@/lib/messages";
import type { TierKey } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Create a Polar checkout for a pump. Amounts live in Polar products —
 * the client only ever sends { projectId, tier }, never a price.
 * Without Polar env vars this runs a simulated checkout (demo mode).
 */
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit("checkout", ip, 10, 60))) {
    return Response.json({ error: "too hot. wait a minute." }, { status: 429 });
  }
  const session = sessionFromCookieHeader(req.headers.get("cookie"));
  if (!session) {
    return Response.json({ error: "sign in with x to pump", code: "login" }, { status: 401 });
  }
  let body: { projectId?: string; tier?: string; name?: string; clientId?: string; ref?: string; promptId?: number; rating?: number; security?: string; captchaId?: string; captchaAnswer?: string; show?: boolean | string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad body" }, { status: 400 });
  }
  // Display identity resolves SERVER-SIDE from the session: show=true rides
  // @handle + avatar, otherwise the pump is anon. Client-sent names are
  // ignored — nobody pumps as someone else.
  const wantsIdentity =
    body.show === true || body.show === "1" || body.show === "true" || body.show === "on";
  const tier = tierByKey(String(body.tier ?? ""));
  if (!tier) return Response.json({ error: "bad tier" }, { status: 400 });

  // Whale gate ($100+): security word = informed consent (pumps are final),
  // math captcha = bot friction. Server-enforced — the sheet's UI is a nicety.
  if (tier.amount >= 100) {
    const security = String(body.security ?? "").trim().toLowerCase();
    if (security !== WHALE_WORD) {
      return Response.json(
        { error: `type "${WHALE_WORD}" to confirm — pumps are final, no refunds` },
        { status: 400 }
      );
    }
    if (!captchaVerify(String(body.captchaId ?? ""), String(body.captchaAnswer ?? ""))) {
      return Response.json(
        { error: "human check failed — a fresh question is waiting" },
        { status: 400 }
      );
    }
  }
  if (!body.projectId || typeof body.projectId !== "string") {
    return Response.json({ error: "bad project" }, { status: 400 });
  }
  // every downstream write keys on the registrable ROOT domain
  const projectDomain = validDomain(body.projectId);
  if (!projectDomain) {
    return Response.json({ error: "bad project" }, { status: 400 });
  }
  // Message is pool-only: the client sends a deck id, the server resolves the
  // text itself. No user-typed words ever reach a receipt.
  const message = await resolvePromptText(body.promptId, "pump");
  if (!message) {
    return Response.json({ error: "pick a line from the deck first" }, { status: 400 });
  }
  if (rejectable(message)) {
    return Response.json({ error: REJECT_HINT }, { status: 400 });
  }
  // Star rating: required, real user input only — clamped hard to 1..5.
  const ratingNum = Math.round(Number(body.rating ?? 0));
  const rating = ratingNum >= 1 && ratingNum <= 5 ? ratingNum : 0;
  if (!rating) {
    return Response.json({ error: "tap some stars first" }, { status: 400 });
  }
  // Source-domain param must look like a board domain; validated against the board
  // again at credit time.
  const ref = validDomain(body.ref) ?? "";

  try {
    await store.ensureInit();
    if (!(await store.projectExists(projectDomain))) {
      return Response.json({ error: "unknown project" }, { status: 404 });
    }
    const displayName = wantsIdentity ? `@${session.handle}` : "";
    // Anon pumps ride the stable pseudonymous tag instead of nothing —
    // resolved server-side from the session sub, never from client input.
    const anonTag = wantsIdentity ? "" : anonAlias(session.sub);
    const clientId = sanitizeClientId(body.clientId);
    const origin = originFrom(req);

    if (!polarEnabled) {
      return Response.json(
        { error: "payments not configured" },
        { status: 503 }
      );
    }

    if (!products[tier.key as TierKey]) {
      return Response.json(
        { error: `tier "${tier.key}" has no polar product configured` },
        { status: 500 }
      );
    }
    const co = await createCheckout({
      tier: tier.key,
      projectId: projectDomain,
      name: displayName,
      avatar: wantsIdentity ? (session.avatar ?? "") : "",
      uid: anonTag,
      clientId,
      ref: ref || undefined,
      message,
      rating,
      origin,
    });
    // pumpOpen := a real checkout session created (server-observed), not the
    // client opening a sheet.
    void store.recordMetric(body.projectId, "pump", 1, ipHash(ip)).catch(() => {});
    return Response.json({ url: co.url });
  } catch (err) {
    console.error("[checkout]", err);
    return Response.json({ error: "checkout failed. try again." }, { status: 500 });
  }
}
