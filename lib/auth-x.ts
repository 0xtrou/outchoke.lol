import { createHash, randomBytes } from "crypto";

/**
 * Direct X (Twitter) OAuth 2.0 Authorization-Code + PKCE flow.
 *
 * Why not Supabase Auth? Hosted GoTrue's x provider currently mishandles
 * long state JWTs (>500 chars — X's state cap) causing silent exchange
 * failures (supabase/supabase#41705). We only need identity (id/handle/
 * avatar) for choke receipts, so we talk to X directly with the app's
 * confidential credentials and mint our own signed session.
 */

export const X_STATE_COOKIE = "ock_x_state";
export const X_VERIFIER_COOKIE = "ock_x_verifier";

export const AUTH_URL = "https://x.com/i/oauth2/authorize";
const TOKEN_URL = "https://api.x.com/2/oauth2/token";
const ME_URL = "https://api.x.com/2/users/me";

// Email rides the app-level "Request email from users" toggle (requires
// privacy-policy + ToS URLs) AND the `users.email` OAuth2 scope — X hard
// 403s the field without it ("Field [confirmed_email] ... requires OAuth2
// scopes: [users.email]", captured in auth_debug 2026-09-02). Field name is
// `confirmed_email` — `email` is not a valid user.fields value. Login must
// never die on it, so fetchXMe degrades gracefully if X rejects anyway.
export const X_SCOPES = "tweet.read users.read offline.access users.email";

export function xCredentials(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.X_CLIENT_ID;
  const clientSecret = process.env.X_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

function b64url(buf: Buffer): string {
  return buf.toString("base64url");
}

export function newVerifier(): string {
  return randomBytes(48).toString("base64url");
}

export function challengeFrom(verifier: string): string {
  return createHash("sha256").update(verifier, "ascii").digest("base64url");
}

export function newState(): string {
  return randomBytes(24).toString("base64url");
}

export function secureCookieOptions(maxAgeSec: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSec,
  };
}

export interface XTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

export async function exchangeXCode(args: {
  code: string;
  verifier: string;
  redirectUri: string;
}): Promise<XTokenResponse> {
  const creds = xCredentials();
  if (!creds) return { error: "config", error_description: "X app not configured" };
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: args.code,
    redirect_uri: args.redirectUri,
    code_verifier: args.verifier,
  });
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
    cache: "no-store",
  });
  return (await res.json()) as XTokenResponse;
}

export interface XIdentity {
  sub: string;
  handle: string;
  name?: string;
  avatar?: string;
  email?: string;
}

export async function fetchXMe(
  accessToken: string
): Promise<{ identity: XIdentity | null; fail?: string; warn?: string }> {
  const first = await fetchXMeOnce(accessToken, true);
  // Degrade if X still rejects the email field (permission off / tier gate).
  if (!first.identity && first.fail?.includes("is not one of")) {
    const retry = await fetchXMeOnce(accessToken, false);
    if (retry.identity) return { identity: retry.identity, fail: `email degraded: ${first.fail}` };
    return retry;
  }
  return first;
}

async function fetchXMeOnce(
  accessToken: string,
  withEmail: boolean
): Promise<{ identity: XIdentity | null; fail?: string; warn?: string }> {
  const res = await fetch(
    `${ME_URL}?user.fields=id,name,username,profile_image_url${withEmail ? ",confirmed_email" : ""}`,
    { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" }
  );
  const body = await res.text();
  if (!res.ok) {
    return { identity: null, fail: `users/me ${res.status}: ${body.slice(0, 200)}` };
  }
  let json: {
    data?: { id?: string; username?: string; name?: string; profile_image_url?: string; confirmed_email?: string };
    errors?: { title?: string; detail?: string }[];
  };
  try {
    json = JSON.parse(body);
  } catch {
    return { identity: null, fail: `users/me 200 non-json: ${body.slice(0, 200)}` };
  }
  const d = json.data;
  if (!d?.id || !d.username) {
    return {
      identity: null,
      fail: `users/me 200 no-identity errors=${JSON.stringify(json.errors ?? null).slice(0, 200)}`,
    };
  }
  return {
    identity: {
      sub: d.id,
      handle: d.username,
      name: d.name,
      avatar: d.profile_image_url?.replace("_normal", "_400x400"),
      email: d.confirmed_email,
    },
    // X withholds fields silently in data but explains why in errors[] —
    // surface it (e.g. FieldUnauthorizedProblem on confirmed_email).
    warn: json.errors?.length ? JSON.stringify(json.errors).slice(0, 300) : !d.confirmed_email && withEmail ? "confirmed_email absent, no errors[]" : undefined,
  };
}
