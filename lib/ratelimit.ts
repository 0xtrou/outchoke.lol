import { rpc } from "./supabase";

/** Cloudflare sets cf-connecting-ip; x-forwarded-for covers other proxies and local dev. */
export function clientIp(req: Request): string {
  const cf = req.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

/**
 * Privacy + key hygiene: buckets never carry raw IPs. Pure-JS 64-bit mix —
 * must stay dependency-free because store imports this module and store is
 * reachable from Edge-runtime bundles (og images) where node:crypto dies.
 *
 * SEEDED with AUTH_SECRET-derived init vectors (secrets are server-only),
 * so the stored hash isn't a plain dictionary-crackable function of the IP
 * anymore — unsalted 64-bit IPv4 spaces can be brute-forced in minutes.
 * Stable while the secret is stable; rotating the salt resets every
 * hash-keyed surface exactly once (view dedupe windows, 30s choke
 * cooldowns, fixed-window limiters) — accepted one-time cost.
 */
const SALT_SRC =
  process.env.AUTH_SECRET ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

function mixInto(seed: number, s: string): number {
  let h = seed >>> 0;
  for (let i = 0; i < s.length; i++) {
    h = ((h ^ s.charCodeAt(i)) * 16777619) >>> 0;
  }
  return h >>> 0;
}

// computed once per isolate; fall back to the historical vectors on
// secret-less dev machines
const SEED_H1 = SALT_SRC ? mixInto(0x9e3779b9, SALT_SRC) : 0x811c9dc5;
const SEED_H2 = SALT_SRC ? mixInto(0x85ebca6b, SALT_SRC) : 0xdeadbeef;

export function ipHash(ip: string): string {
  let h1 = SEED_H1;
  let h2 = SEED_H2;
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
