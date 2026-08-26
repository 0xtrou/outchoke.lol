import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import {
  AUTH_URL,
  X_SCOPES,
  X_STATE_COOKIE,
  X_VERIFIER_COOKIE,
  challengeFrom,
  newVerifier,
  newState,
  secureCookieOptions,
  xCredentials,
} from "@/lib/auth-x";

export const dynamic = "force-dynamic";

/** Starts the direct-X OAuth2 PKCE flow (see lib/auth-x.ts for why). */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const creds = xCredentials();
  if (!creds) return Response.json({ error: "login not configured" }, { status: 503 });
  if (!(await rateLimit("authlogin", clientIp(req), 10, 60))) {
    return Response.json({ error: "too hot. wait a minute." }, { status: 429 });
  }

  const verifier = newVerifier();
  const state = newState();
  const redirectUri = `${url.origin}/api/auth/x/callback`;

  const authorize =
    `${AUTH_URL}?response_type=code` +
    `&client_id=${encodeURIComponent(creds.clientId)}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&scope=${encodeURIComponent(X_SCOPES)}` +
    `&state=${encodeURIComponent(state)}` +
    `&code_challenge=${challengeFrom(verifier)}` +
    `&code_challenge_method=s256`;

  const jar = await cookies();
  jar.set(X_VERIFIER_COOKIE, verifier, secureCookieOptions(600));
  jar.set(X_STATE_COOKIE, state, secureCookieOptions(600));

  return NextResponse.redirect(authorize);
}
