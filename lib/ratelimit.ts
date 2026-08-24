import { cmd, pipeline, redisEnabled } from "./redis";

const buckets = new Map<string, { count: number; reset: number }>();

function memoryLimit(key: string, max: number, windowSec: number): boolean {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowSec * 1000 });
    if (buckets.size > 5000) for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
    return true;
  }
  b.count += 1;
  return b.count <= max;
}

/** Fixed-window limiter. Returns true when the request is allowed. */
export async function rateLimit(
  scope: string,
  ip: string,
  max: number,
  windowSec: number
): Promise<boolean> {
  if (!redisEnabled) return memoryLimit(`${scope}:${ip}`, max, windowSec);
  const windowBucket = Math.floor(Date.now() / (windowSec * 1000));
  const key = `rl:${scope}:${ip}:${windowBucket}`;
  const res = await pipeline([
    ["INCR", key],
    ["EXPIRE", key, String(windowSec + 1)],
  ]);
  return Number(res[0]) <= max;
}

export function clientIp(req: Request): string {
  // On Vercel, x-forwarded-for is set by the platform (client IP first).
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

export async function peekCount(scope: string, ip: string): Promise<number> {
  const key = `rl:${scope}:${ip}`;
  if (!redisEnabled) return buckets.get(key)?.count ?? 0;
  return Number((await cmd(["GET", key])) ?? 0);
}
