import { captchaIssue } from "@/lib/captcha";

export const dynamic = "force-dynamic";

/** Whale-gate challenge: math captcha for $100+ pump checkouts. */
export async function GET() {
  return Response.json(captchaIssue(), { headers: { "cache-control": "no-store" } });
}
