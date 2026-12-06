import { createHmac, timingSafeEqual } from "node:crypto";
import { CONFIRM_WORD as WHALE_WORD } from "./power";
import { authSecret } from "./secret";

/**
 * Stateless math-captcha for big-pour gating. The challenge
 * answer lives inside an HMAC-signed payload the client carries back —
 * no server storage, replay-bounded by expiry. Friction gate for big
 * pumps, not bank auth.
 */
const TTL_MS = 10 * 60 * 1000;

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
  let expected: string;
  try {
    expected = sign(p64);
  } catch {
    return false;
  }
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
  return createHmac("sha256", authSecret("captcha")).update(payload).digest("base64url");
}
