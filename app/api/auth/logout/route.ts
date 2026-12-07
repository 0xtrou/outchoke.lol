import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/session";
import { BASE_PATH } from "@/lib/base-path";

export const dynamic = "force-dynamic";

async function clearAndRedirect(origin: string) {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  return NextResponse.redirect(`${origin}${BASE_PATH}`);
}

export async function GET(req: Request) {
  return clearAndRedirect(new URL(req.url).origin);
}

export async function POST(req: Request) {
  return clearAndRedirect(new URL(req.url).origin);
}
