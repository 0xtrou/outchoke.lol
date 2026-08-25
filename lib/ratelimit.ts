import { createHash } from "node:crypto";
import { rpc } from "./supabase";

/** Vercel sets x-forwarded-for (client IP first). */
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

/** Privacy + key hygiene: buckets never carry raw IPs. */
export function ipHash(ip: string): string {
  return createHash("sha256").update(`outchoke:${ip}`).digest("hex").slice(0, 24);
}

/** Fixed-window limiter, Postgres-backed. Returns true when allowed. */
export async function rateLimit(
  scope: string,
  ip: string,
  max: number,
  windowSec: number
): Promise<boolean> {
  return rpc<boolean>("rate_limit_check", {
    p_scope: scope,
    p_ip_hash: ipHash(ip),
    p_max: max,
    p_window_sec: windowSec,
  });
}

export async function peekCount(scope: string, ip: string): Promise<number> {
  void scope;
  void ip;
  return 0;
}
