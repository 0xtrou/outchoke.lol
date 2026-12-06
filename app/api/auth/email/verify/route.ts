import { cookies } from "next/headers";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { checkOtp, normalizeCode, normalizeEmail } from "@/lib/otp";
import { authStore } from "@/lib/db/auth";
import { SESSION_COOKIE, createSessionToken, sessionCookieOptions } from "@/lib/session";

export const dynamic = "force-dynamic";

/** One generic failure for every bad path — wrong, expired, used, locked or
 *  unknown address all look the same from outside. */
const BAD = () =>
  Response.json({ error: "that code didn't work. check it or request a new one." }, { status: 400 });

/**
 * Step 2 of email sign-in: check the code (attempt counted atomically before
 * the compare, constant-time compare, single-use consume), find-or-create the
 * account by normalized email, mint the signed session cookie.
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
  if (!(await rateLimit("otp-verify-ip", ip, 30, 600))) {
    return Response.json({ error: "too many tries. wait a few minutes." }, { status: 429 });
  }
  let body: { email?: unknown; code?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad body" }, { status: 400 });
  }
  const email = normalizeEmail(body.email);
  const code = normalizeCode(body.code);
  if (!email || !code) return BAD();
  if (!(await rateLimit("otp-verify-email", `email:${email}`, 15, 600))) {
    return Response.json({ error: "too many tries. wait a few minutes." }, { status: 429 });
  }

  try {
    const rec = await authStore.attemptOtp(email);
    if (!rec) return BAD();
    if (checkOtp(rec, email, code) !== "ok") return BAD();
    if (!(await authStore.consumeOtp(rec.id))) return BAD();

    const account = await authStore.accountForEmail(email);
    const jar = await cookies();
    jar.set(
      SESSION_COOKIE,
      createSessionToken({ sub: account.sub, handle: account.handle, email: account.email }),
      sessionCookieOptions()
    );
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[auth:email:verify]", err);
    return Response.json({ error: "sign-in is unavailable right now. try again soon." }, { status: 503 });
  }
}
