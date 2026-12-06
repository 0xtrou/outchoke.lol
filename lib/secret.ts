/**
 * AUTH_SECRET keys session cookies, OTP hashes and the big-pour captcha.
 * Production fails closed without it (callers treat the throw as "no
 * session" / 500); dev and tests get a fixed per-purpose fallback.
 */
export function authSecret(purpose: string): string {
  const s = process.env.AUTH_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET is not set");
  return `outchoke-dev-secret:${purpose}`;
}
