import { captchaIssue } from "@/lib/captcha";

export const dynamic = "force-dynamic";

/** Big-pour gate: math captcha for pumps at/above CONFIRM_THRESHOLD_POWER. */
export async function GET() {
  return Response.json(captchaIssue(), { headers: { "cache-control": "no-store" } });
}
