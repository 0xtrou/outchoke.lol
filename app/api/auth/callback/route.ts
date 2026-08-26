import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  PKCE_COOKIE,
  RETURN_TO_COOKIE,
  SESSION_COOKIE,
  createSessionToken,
  sessionCookieOptions,
} from "@/lib/session";

export const dynamic = "force-dynamic";

interface SupabaseTokenResponse {
  user?: {
    id?: string;
    user_metadata?: Record<string, unknown>;
    identities?: { identity_data?: Record<string, unknown> }[];
  };
}

function pickString(...vals: unknown[]): string | undefined {
  for (const v of vals) {
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return undefined;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const qError = url.searchParams.get("error");
  const qCode = url.searchParams.get("code");
  const jar = await cookies();
  const verifier = jar.get(PKCE_COOKIE)?.value;
  console.log(
    `[auth] cb enter error=${qError ?? "-"} code=${qCode ? "yes" : "no"} verifier=${verifier ? "yes" : "MISSING"}`
  );
  const fail = () => NextResponse.redirect(`${url.origin}/?login=failed`);

  const code = url.searchParams.get("code");
  if (!code || !verifier || !process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) {
    return fail();
  }

  try {
    const res = await fetch(
      `${process.env.SUPABASE_URL.replace(/\/+$/, "")}/auth/v1/token?grant_type=pkce`,
      {
        method: "POST",
        headers: {
          apikey: process.env.SUPABASE_ANON_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
        cache: "no-store",
      }
    );
    if (!res.ok) {
      console.error(`[auth] token exchange ${res.status}: ${(await res.text()).slice(0, 300)}`);
      throw new Error(`token ${res.status}`);
    }
    const data = (await res.json()) as SupabaseTokenResponse;

    const meta = data.user?.user_metadata ?? {};
    const ident = data.user?.identities?.[0]?.identity_data ?? {};
    const sub = data.user?.id;
    const handle = pickString(meta.user_name, meta.preferred_username, meta.name, ident.user_name);
    const name = pickString(meta.full_name, meta.name, ident.full_name);
    const avatar = pickString(meta.avatar_url, meta.picture, ident.avatar_url);

    if (!sub || !handle) throw new Error("no twitter identity in token response");

    jar.set(SESSION_COOKIE, createSessionToken({ sub, handle, name, avatar }), sessionCookieOptions());
    jar.delete(PKCE_COOKIE);

    const returnTo = jar.get(RETURN_TO_COOKIE)?.value ?? "/";
    jar.delete(RETURN_TO_COOKIE);
    return NextResponse.redirect(
      `${url.origin}${returnTo.startsWith("/") ? returnTo : "/"}`
    );
  } catch (err) {
    console.error("[auth] callback", err);
    jar.delete(PKCE_COOKIE);
    jar.delete(RETURN_TO_COOKIE);
    return fail();
  }
}
