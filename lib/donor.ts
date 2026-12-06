import { createHash } from "node:crypto";

/**
 * Donator identity. The raw email exists ONLY inside the webhook handler —
 * everything persisted or rendered uses these derived forms:
 *   key    = sha256(lower(email))[0:24]   (stable /u/ url key)
 *   donor  = truncated email              (j***@gmail.com)
 */

export function donorKey(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 24);
}

export function truncateEmail(email: string): string {
  const [local, domain] = email.trim().toLowerCase().split("@");
  if (!domain) return "***";
  const head = local.slice(0, 1) || "*";
  return `${head}***@${domain}`;
}

/** Handle wins display; truncated email always rides along in parens. */
export function donorDisplay(handle: string, email: string): string {
  const trunc = truncateEmail(email);
  const h = handle.trim();
  return h ? `${h} (${trunc})` : trunc;
}

/**
 * Stable pseudonymous tag for anonymous actions (SERVER-ONLY — node crypto;
 * the universal parts live in lib/anon.ts):
 *   anon#xxxxxx = "anon#" + sha256(account sub)[0:6]
 * One account rides one tag across pumps AND chokes; X subs are large
 * snowflakes, so the tag isn't reversible without already knowing the id.
 */
export function anonAlias(sub: string): string {
  const h = createHash("sha256").update(String(sub ?? "").trim()).digest("hex");
  return `anon#${h.slice(0, 6)}`;
}
