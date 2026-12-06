import { clientIp, ipHash, rateLimit } from "@/lib/ratelimit";
import { OTP_TTL_SEC, generateOtp, hashOtp, normalizeEmail } from "@/lib/otp";
import { sendOtpEmail } from "@/lib/email";
import { authStore } from "@/lib/db/auth";

export const dynamic = "force-dynamic";

const SENT = { ok: true, message: "if that address can sign in, a 6-digit code is on its way." };

/**
 * Step 1 of email sign-in: mint a 6-digit code, store only its HMAC, email it.
 * The response is identical whether or not an account exists for the address
 * (accounts are created on first verified code, so there is nothing to leak).
 */
export async function POST(req: Request) {
  try {
    return await handle(req);
  } catch (err) {
    console.error("[auth:email]", err);
    return Response.json({ error: "sign-in is unavailable right now. try again soon." }, { status: 503 });
  }
}

async function handle(req: Request): Promise<Response> {
  const ip = clientIp(req);
  if (!(await rateLimit("otp-start-ip", ip, 10, 600))) {
    return Response.json({ error: "too many codes requested. wait a few minutes." }, { status: 429 });
  }
  let body: { email?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad body" }, { status: 400 });
  }
  const email = normalizeEmail(body.email);
  if (!email) {
    return Response.json({ error: "that doesn't look like an email address" }, { status: 400 });
  }
  // Per-address limits: short burst + daily ceiling. Keys are salted hashes.
  if (
    !(await rateLimit("otp-start-email", `email:${email}`, 3, 600)) ||
    !(await rateLimit("otp-start-email-day", `email:${email}`, 10, 86400))
  ) {
    return Response.json({ error: "too many codes requested. wait a few minutes." }, { status: 429 });
  }

  const code = generateOtp();
  try {
    await authStore.issueOtp(email, hashOtp(email, code), Date.now() + OTP_TTL_SEC * 1000, ipHash(ip));
  } catch (err) {
    console.error("[auth:email:start] store", err);
    return Response.json({ error: "sign-in is unavailable right now. try again soon." }, { status: 503 });
  }
  const sent = await sendOtpEmail(email, code, OTP_TTL_SEC / 60);
  if (!sent) {
    return Response.json({ error: "couldn't send the email right now. try again soon." }, { status: 503 });
  }
  return Response.json(SENT, { headers: { "Cache-Control": "no-store" } });
}
