import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { call, supabaseEnabled } from "@/lib/supabase";
import { store } from "@/lib/store";
import { SESSION_COOKIE, createSessionToken, sessionCookieOptions } from "@/lib/session";
import {
  X_STATE_COOKIE,
  X_VERIFIER_COOKIE,
  exchangeXCode,
  fetchXMe,
} from "@/lib/auth-x";

export const dynamic = "force-dynamic";

/** TEMP diagnostics — failures land in Postgres so they survive log lag. */
async function dbg(tag: string, detail: string) {
  if (!supabaseEnabled) return;
  try {
    await call("auth_debug", {
      method: "POST",
      body: JSON.stringify({ tag: `x:${tag}`, detail: detail.slice(0, 500) }),
    });
  } catch {
    /* never block auth on telemetry */
  }
}

/**
 * OAuth return leg: X lands here with ?code + ?state. Verify state against
 * our cookie, exchange the code with our confidential credentials, pull the
 * identity from users/me, and mint the signed session cookie that
 * /api/choke trusts.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = url.origin;
  const jar = await cookies();
  const fail = () => NextResponse.redirect(`${origin}/?login=failed`);

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const expectedState = jar.get(X_STATE_COOKIE)?.value;
  const verifier = jar.get(X_VERIFIER_COOKIE)?.value;

  if (!code || !state || !expectedState || state !== expectedState || !verifier) {
    await dbg(
      "enter-fail",
      `code=${code ? "yes" : "no"} state_match=${Boolean(state && expectedState && state === expectedState)} verifier=${verifier ? "yes" : "MISSING"}`
    );
    jar.delete(X_STATE_COOKIE);
    jar.delete(X_VERIFIER_COOKIE);
    return fail();
  }

  try {
    const token = await exchangeXCode({
      code,
      verifier,
      redirectUri: `${origin}/api/auth/x/callback`,
    });
    if (!token.access_token) {
      await dbg(
        "token-fail",
        `${token.error ?? "?"}: ${token.error_description ?? "no access_token"}`
      );
      jar.delete(X_STATE_COOKIE);
      jar.delete(X_VERIFIER_COOKIE);
      return fail();
    }

    const { identity, fail: meFail, warn } = await fetchXMe(token.access_token);
    if (!identity) {
      await dbg("identity-fail", meFail ?? "users/me returned no usable identity");
      jar.delete(X_STATE_COOKIE);
      jar.delete(X_VERIFIER_COOKIE);
      return fail();
    }

    // Roster upserts — best-effort, never block or fail the login leg.
    store.upsertUserProfile(identity.sub, identity.handle, identity.name ?? null).catch((e) =>
      console.warn("[auth:x] profile upsert failed", e)
    );
    if (identity.email) {
      // Account owner's own email, granted via the X app's email permission —
      // stored as the marketing email (users.email).
      store.upsertUserEmail(identity.sub, identity.email).catch((e) =>
        console.warn("[auth:x] email upsert failed", e)
      );
    }

    // Email must NOT ride the session cookie — sub/handle/name/avatar only.
    jar.set(
      SESSION_COOKIE,
      createSessionToken({ sub: identity.sub, handle: identity.handle, name: identity.name, avatar: identity.avatar }),
      sessionCookieOptions()
    );
    await dbg(
      "success",
      `handle=@${identity.handle} email=${identity.email ? "yes" : "absent"}` +
        (meFail ? ` ${meFail}` : "") +
        (warn ? ` warn=${warn}` : "")
    );
    jar.delete(X_STATE_COOKIE);
    jar.delete(X_VERIFIER_COOKIE);
    return NextResponse.redirect(`${origin}/`);
  } catch (err) {
    console.error("[auth:x] callback", err);
    await dbg("exception", String(err).slice(0, 480));
    return fail();
  }
}
