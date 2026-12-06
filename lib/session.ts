import { createHmac, timingSafeEqual } from "crypto";

export const SESSION_COOKIE = "ock_session";

const SESSION_TTL_SEC = 60 * 60 * 24 * 30;

/** Signed (not encrypted) httpOnly cookie payload. `sub` = account id,
 *  `handle` = the public pseudonym shown on opted-in receipts, `email` =
 *  the account's own sign-in address (only ever rendered back to its owner). */
export interface Session {
  sub: string;
  handle: string;
  email: string;
  iat: number;
  exp: number;
}

function b64url(buf: Buffer): string {
  return buf.toString("base64url");
}

function secret(): string {
  return (
    process.env.AUTH_SECRET ||
    `${process.env.SUPABASE_SERVICE_ROLE_KEY ?? ""}:ock-session`
  );
}

function sign(data: string): string {
  return b64url(createHmac("sha256", secret()).update(data).digest());
}

export function createSessionToken(p: Omit<Session, "iat" | "exp">): string {
  const now = Math.floor(Date.now() / 1000);
  const s: Session = { ...p, iat: now, exp: now + SESSION_TTL_SEC };
  const body = b64url(Buffer.from(JSON.stringify(s)));
  return `${body}.${sign(body)}`;
}

/** FAIL-CLOSED: malformed, tampered or expired → null. */
export function verifySessionToken(token: string | undefined | null): Session | null {
  if (!token) return null;
  const dot = token.indexOf(".");
  if (dot <= 0 || token.indexOf(".", dot + 1) !== -1) return null;
  const body = token.slice(0, dot);
  const mac = token.slice(dot + 1);
  let expected: Buffer;
  try {
    expected = Buffer.from(sign(body));
  } catch {
    return null;
  }
  let got: Buffer;
  try {
    got = Buffer.from(mac);
  } catch {
    return null;
  }
  if (got.length !== expected.length || !timingSafeEqual(got, expected)) return null;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString()) as Session;
    if (!s.sub || !s.handle || !s.email || typeof s.exp !== "number") return null;
    if (s.exp <= Math.floor(Date.now() / 1000)) return null;
    return s;
  } catch {
    return null;
  }
}

export function sessionFromCookieHeader(header: string | null): Session | null {
  if (!header) return null;
  const match = header.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`));
  return match ? verifySessionToken(decodeURIComponent(match[1])) : null;
}

export function sessionCookieOptions(maxAgeSec = SESSION_TTL_SEC) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSec,
  };
}
