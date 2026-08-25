import { rpc } from "./supabase";

/** Vercel sets x-forwarded-for (client IP first). */
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

/**
 * Privacy + key hygiene: buckets never carry raw IPs. Pure-JS 64-bit mix —
 * must stay dependency-free because store imports this module and store is
 * reachable from Edge-runtime bundles (og images) where node:crypto dies.
 */
export function ipHash(ip: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0xdeadbeef;
  for (let i = 0; i < ip.length; i++) {
    const c = ip.charCodeAt(i);
    h1 = ((h1 ^ c) * 16777619) >>> 0;
    h2 = ((h2 ^ c) * 2654435761) >>> 0;
  }
  return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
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
