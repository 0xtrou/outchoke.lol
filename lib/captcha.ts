import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Stateless math-captcha for whale-tier checkout gating. The challenge
 * answer lives inside an HMAC-signed payload the client carries back —
 * no server storage, replay-bounded by expiry. Friction gate for $100+
 * pumps, not bank auth.
 */
const SECRET =
  process.env.POLAR_WEBHOOK_SECRET ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "outchoke-dev-secret";
const TTL_MS = 10 * 60 * 1000;

/** The whale security word — typing it is informed consent: pumps are final. */
export const WHALE_WORD = "final";

export function captchaIssue(): { id: string; question: string } {
  const a = 2 + Math.floor(Math.random() * 8);
  const b = 2 + Math.floor(Math.random() * 8);
  const payload = JSON.stringify({ a, b, exp: Date.now() + TTL_MS });
  const p64 = Buffer.from(payload).toString("base64url");
  return { id: `${p64}.${sign(p64)}`, question: `what is ${a} + ${b}?` };
}

export function captchaVerify(id: string, answer: string): boolean {
  const dot = id.lastIndexOf(".");
  if (dot <= 0) return false;
  const p64 = id.slice(0, dot);
  const sig = id.slice(dot + 1);
  const expected = sign(p64);
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try {
    const payload = JSON.parse(Buffer.from(p64, "base64url").toString()) as {
      a: number;
      b: number;
      exp: number;
    };
    if (Date.now() > payload.exp) return false;
    return String(payload.a + payload.b) === answer.trim();
  } catch {
    return false;
  }
}

function sign(payload: string): string {
  return createHmac("sha256", SECRET).update(payload).digest("base64url");
}
