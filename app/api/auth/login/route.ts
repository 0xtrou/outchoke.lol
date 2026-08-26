import { createHash } from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import {
  PKCE_COOKIE,
  RETURN_TO_COOKIE,
  newCodeVerifier,
} from "@/lib/session";

export const dynamic = "force-dynamic";

function safeReturnTo(raw: string | null, origin: string): string {
  if (!raw) return "/";
  try {
    const u = new URL(raw, origin);
    return u.origin === origin ? u.pathname + u.search : "/";
  } catch {
    return "/";
  }
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) {
    return Response.json({ error: "login not configured" }, { status: 503 });
  }
  if (!(await rateLimit("authlogin", clientIp(req), 10, 60))) {
    return Response.json({ error: "easy, turbo" }, { status: 429 });
  }

  const verifier = newCodeVerifier();
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const authorizeUrl =
    `${process.env.SUPABASE_URL.replace(/\/+$/, "")}/auth/v1/authorize` +
    `?provider=twitter` +
    `&redirect_to=${encodeURIComponent(url.origin + "/api/auth/callback")}` +
    `&code_challenge=${challenge}` +
    `&code_challenge_method=s256`;

  const jar = await cookies();
  jar.set(PKCE_COOKIE, verifier, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  jar.set(RETURN_TO_COOKIE, safeReturnTo(url.searchParams.get("returnTo"), url.origin), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });

  return NextResponse.redirect(authorizeUrl);
}
