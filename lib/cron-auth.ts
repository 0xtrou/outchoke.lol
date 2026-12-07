import { timingSafeEqual } from "node:crypto";

/**
 * True when the request carries `Authorization: Bearer <secret>` for a secret
 * that is configured: CRON_SECRET (what Vercel cron sends) or WORKER_SECRET
 * (manual calls). Unset secrets never match, so nothing is authorized by default.
 */
export function bearerMatches(req: Request, env: NodeJS.ProcessEnv = process.env): boolean {
  const m = /^Bearer (.+)$/.exec(req.headers.get("authorization") ?? "");
  if (!m) return false;
  const given = Buffer.from(m[1]);
  let ok = false;
  for (const secret of [env.CRON_SECRET, env.WORKER_SECRET]) {
    if (!secret) continue;
    const want = Buffer.from(secret);
    // equal lengths only (timingSafeEqual throws otherwise); the length of a secret is not a secret
    if (want.length === given.length && timingSafeEqual(want, given)) ok = true;
  }
  return ok;
}
