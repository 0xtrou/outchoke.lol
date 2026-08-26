import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, createSessionToken, sessionCookieOptions } from "@/lib/session";
import { supabaseAuthServer } from "@/lib/supabase-auth-server";
import { call, supabaseEnabled } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** TEMP diagnostics — failures land in Postgres so they survive log lag. */
async function dbg(tag: string, detail: string) {
  if (!supabaseEnabled) return;
  try {
    await call("auth_debug", {
      method: "POST",
      body: JSON.stringify({ tag, detail: detail.slice(0, 500) }),
    });
  } catch (e) {
    console.error("[auth] dbg failed", tag, e);
  }
}

interface Identity {
  sub: string;
  handle: string;
  name?: string;
  avatar?: string;
}

function extractIdentity(user: {
  id?: string;
  user_metadata?: Record<string, unknown>;
  identities?: { identity_data?: Record<string, unknown> }[];
}): Identity | null {
  const meta = user.user_metadata ?? {};
  const ident = user.identities?.[0]?.identity_data ?? {};
  const pick = (...vals: unknown[]): string | undefined => {
    for (const v of vals) if (typeof v === "string" && v.trim()) return v.trim();
    return undefined;
  };
  const sub = user.id;
  const handle = pick(meta.user_name, meta.preferred_username, meta.name, ident.user_name);
  if (!sub || !handle) return null;
  return {
    sub,
    handle: handle.replace(/^@/, ""),
    name: pick(meta.full_name, meta.name, ident.full_name),
    avatar: pick(meta.avatar_url, meta.picture, ident.avatar_url),
  };
}

/**
 * OAuth return leg: hosted GoTrue lands here with ?code=… after X consent.
 * The @supabase/ssr client completes PKCE against the cookies the browser
 * client parked; identity is then mirrored into our signed session cookie —
 * the only credential /api/choke trusts.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = url.origin;
  const jar = await cookies();
  const fail = () => NextResponse.redirect(`${origin}/?login=failed`);

  const code = url.searchParams.get("code");
  if (!code || !process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) {
    console.log(
      `[auth] cb enter error=${url.searchParams.get("error") ?? "-"} code=${code ? "yes" : "no"}`
    );
    await dbg(
      "enter-fail",
      `error=${url.searchParams.get("error") ?? "-"} desc=${url.searchParams.get("error_description") ?? "-"} code=${code ? "yes" : "no"}`
    );
    return fail();
  }
  await dbg("enter-ok", "code present");

  try {
    const supabase = await supabaseAuthServer();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data?.user) {
      console.error("[auth] exchange failed:", error?.message ?? "no user");
      await dbg("exchange-fail", error?.message ?? "no user");
      return fail();
    }
    const identity = extractIdentity(data.user);
    if (!identity) {
      console.error("[auth] no x identity in user object");
      await dbg("identity-fail", JSON.stringify(data.user.user_metadata ?? {}).slice(0, 480));
      return fail();
    }

    jar.set(SESSION_COOKIE, createSessionToken(identity), sessionCookieOptions());
    await dbg("success", `handle=${identity.handle}`);
    return NextResponse.redirect(`${origin}/`);
  } catch (err) {
    console.error("[auth] callback", err);
    await dbg("exception", String(err).slice(0, 480));
    return fail();
  }
}
