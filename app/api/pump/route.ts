import { store } from "@/lib/store";
import { rateLimit, clientIp, ipHash } from "@/lib/ratelimit";
import { sanitizeClientId, validDomain } from "@/lib/validate";
import { MIN_SPEND_POWER, MAX_SPEND_POWER, POWER_MULTIPLE, CONFIRM_THRESHOLD_POWER, CONFIRM_WORD, toPower, bandForPower } from "@/lib/power";
import { captchaVerify } from "@/lib/captcha";
import { sessionFromCookieHeader } from "@/lib/session";
import { anonAlias } from "@/lib/donor";
import { rejectable, REJECT_HINT } from "@/lib/moderation";
import { resolvePromptText } from "@/lib/messages";

export const dynamic = "force-dynamic";

/**
 * Spend POWER to pump — instant, no checkout redirect. The third money gate:
 * fail-closed session, server-side catalog pricing (client sends only an
 * integer power amount), one-time nonce for idempotency, atomic overdraft-
 * proof debit inside `spend_power`.
 */
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit("pump", ip, 30, 60))) {
    return Response.json({ error: "too hot. wait a minute." }, { status: 429 });
  }
  const session = sessionFromCookieHeader(req.headers.get("cookie"));
  if (!session) {
    return Response.json({ error: "sign in with x to pump", code: "login" }, { status: 401 });
  }

  let body: {
    projectId?: string;
    power?: number | string;
    nonce?: string;
    confirm?: string;
    name?: string;
    clientId?: string;
    ref?: string;
    promptId?: number;
    noQuote?: boolean;
    rating?: number;
    security?: string;
    captchaId?: string;
    captchaAnswer?: string;
    show?: boolean | string;
  };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad body" }, { status: 400 });
  }

  // Display identity resolves SERVER-SIDE from the session: show=true rides
  // @handle + avatar, otherwise the pump rides the stable anon# tag.
  const wantsIdentity =
    body.show === true || body.show === "1" || body.show === "true" || body.show === "on";

  // Catalog pricing: integer PWR only, chipped granularity enforced.
  const power = Math.round(Number(body.power ?? 0));
  if (!Number.isFinite(power) || power < MIN_SPEND_POWER || power > MAX_SPEND_POWER || power % POWER_MULTIPLE !== 0) {
    return Response.json({ error: "bad power amount" }, { status: 400 });
  }

  // Big spends need the typed confirmation word — informed consent, still final.
  if (power >= CONFIRM_THRESHOLD_POWER) {
    const security = String(body.security ?? "").trim().toLowerCase();
    if (security !== CONFIRM_WORD) {
      return Response.json(
        { error: `type "${CONFIRM_WORD}" to confirm — pumps are final, no refunds` },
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

  const nonce = String(body.nonce ?? "");
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(nonce)) {
    return Response.json({ error: "bad nonce" }, { status: 400 });
  }

  if (!body.projectId || typeof body.projectId !== "string") {
    return Response.json({ error: "bad project" }, { status: 400 });
  }
  const projectDomain = validDomain(body.projectId);
  if (!projectDomain) {
    return Response.json({ error: "bad project" }, { status: 400 });
  }

  // 2026-08-27 product change: explicit no-quote opt-in beats old required-quote rule
  const noQuote = body.noQuote === true;
  const message = noQuote ? "" : await resolvePromptText(body.promptId, "pump");
  if (!noQuote && !message) {
    return Response.json({ error: "pick a line from the deck first" }, { status: 400 });
  }
  if (message && rejectable(message)) {
    return Response.json({ error: REJECT_HINT }, { status: 400 });
  }
  const ratingNum = Math.round(Number(body.rating ?? 0));
  const rating = ratingNum >= 1 && ratingNum <= 5 ? ratingNum : 0;
  if (!rating) {
    return Response.json({ error: "tap some stars first" }, { status: 400 });
  }
  const ref = validDomain(body.ref) ?? "";

  try {
    await store.ensureInit();
    if (!(await store.projectExists(projectDomain))) {
      return Response.json({ error: "unknown project" }, { status: 404 });
    }

    const displayName = wantsIdentity ? `@${session.handle}` : "";
    const anonUid = wantsIdentity ? "" : anonAlias(session.sub);

    // spend_power's contract is DISPLAY units (integer PWR) — it applies the
    // ×10 stored conversion itself. Passing toStored() here double-scales the
    // debit (the 10× "broke with ample balance" bug).
    const result = await store.spendPower({
      projectId: projectDomain,
      sub: session.sub,
      nonce,
      power,
      band: bandForPower(power).key,
      name: displayName,
      avatar: wantsIdentity ? (session.avatar ?? "") : "",
      anonUid,
      clientId: sanitizeClientId(body.clientId),
      refDomain: ref,
      msg: message,
      rating,
    });

    if (!result.ok) {
      if (result.code === "broke") {
        return Response.json(
          {
            error: "not enough power — grab some first",
            code: "broke",
            // server-folded truth (stored scale) — beats the client's stale
            // wallet chip, which is what made the modal self-contradictory
            ...(typeof result.balance === "number" ? { balance: toPower(result.balance) } : {}),
          },
          { status: 402 }
        );
      }
      if (result.code === "dup") {
        return Response.json(
          { error: "that pump already landed — refresh and go again", code: "dup" },
          { status: 200 }
        );
      }
      return Response.json({ error: "bad pump request", code: result.code }, { status: 400 });
    }

    // A completed spend is a REAL pump-open signal (was: checkout created).
    void store.recordMetric(body.projectId, "pump", 1, ipHash(ip)).catch(() => {});

    return Response.json({
      ok: true,
      balance: toPower(result.balance ?? 0),
      rid: result.rid,
      from: result.from,
      to: result.to,
    });
  } catch (err) {
    console.error("[pump]", err);
    return Response.json({ error: "pump failed. try again." }, { status: 500 });
  }
}
