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

// No email scope exists in X OAuth 2.0 — email rides the app-level
// "Request email from users" toggle in the developer portal (requires
// privacy-policy + ToS URLs on the app, enabled 2026-09-02 after X started
// 400-ing user.fields=email for apps without it instead of just withholding).
// Users without a verified email come back with an email_not_found error and
// no email — tolerated-absent, login proceeds unchanged.
export const X_SCOPES = "tweet.read users.read offline.access";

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
): Promise<{ identity: XIdentity | null; fail?: string }> {
  const res = await fetch(
    `${ME_URL}?user.fields=id,name,username,profile_image_url,email`,
    { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" }
  );
  const body = await res.text();
  if (!res.ok) {
    return { identity: null, fail: `users/me ${res.status}: ${body.slice(0, 200)}` };
  }
  let json: {
    data?: { id?: string; username?: string; name?: string; profile_image_url?: string; email?: string };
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
      email: d.email,
    },
  };
}
