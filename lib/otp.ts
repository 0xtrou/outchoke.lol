import { createHmac, timingSafeEqual } from "crypto";

/**
 * Email one-time codes — PURE helpers (no I/O) so they stay unit-testable.
 *
 * Rules (load-bearing):
 *   • 6 digits, uniform (Web Crypto, never Math.random).
 *   • Stored ONLY as an HMAC-SHA256 of `email \n code`, keyed by the server
 *     secret — a leaked table row can't be brute-forced offline without it.
 *   • 10-minute expiry, 5 attempts per code, single use. The DB enforces the
 *     same rules atomically (`auth_otp_attempt` / `auth_otp_consume`); this
 *     module re-checks them so a buggy RPC can never widen the gate.
 *   • Compare in constant time.
 */

export const OTP_LENGTH = 6;
export const OTP_TTL_SEC = 10 * 60;
export const OTP_MAX_ATTEMPTS = 5;

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

/** Account key: trimmed + lowercased. Null when it isn't a plausible address. */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const e = raw.trim().toLowerCase();
  if (e.length < 3 || e.length > 254) return null;
  const at = e.lastIndexOf("@");
  if (at < 1 || at > 64) return null;
  return EMAIL_RE.test(e) ? e : null;
}

/** Strip spaces/dashes users paste in; null unless exactly 6 digits remain. */
export function normalizeCode(raw: unknown): string | null {
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const c = String(raw).replace(/[\s-]/g, "");
  return /^\d{6}$/.test(c) ? c : null;
}

/** Uniform integer in [0, max) from Web Crypto (Node + Workers), rejection-sampled. */
export function secureRandomInt(max: number): number {
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % max;
  }
}

export function generateOtp(rand: (max: number) => number = secureRandomInt): string {
  return String(rand(10 ** OTP_LENGTH)).padStart(OTP_LENGTH, "0");
}

export function otpSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    `${process.env.SUPABASE_SERVICE_ROLE_KEY ?? ""}:ock-otp`
  );
}

export function hashOtp(email: string, code: string, secret: string = otpSecret()): string {
  return createHmac("sha256", secret).update(`${email}\n${code}`).digest("hex");
}

export function safeEqualHex(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length !== bb.length) {
    // still burn a compare so length mismatches don't return measurably faster
    timingSafeEqual(ab, ab);
    return false;
  }
  return timingSafeEqual(ab, bb);
}

export interface OtpRecord {
  codeHash: string;
  expiresAt: number; // epoch ms
  /** attempts INCLUDING the one being checked now */
  attempts: number;
  consumedAt: number | null;
}

export type OtpVerdict = "ok" | "mismatch" | "expired" | "locked" | "consumed";

/** Decide one verification attempt against a stored code. */
export function checkOtp(
  rec: OtpRecord,
  email: string,
  code: string,
  now: number = Date.now(),
  secret: string = otpSecret()
): OtpVerdict {
  if (rec.consumedAt !== null) return "consumed";
  if (now >= rec.expiresAt) return "expired";
  if (rec.attempts > OTP_MAX_ATTEMPTS) return "locked";
  return safeEqualHex(hashOtp(email, code, secret), rec.codeHash) ? "ok" : "mismatch";
}
