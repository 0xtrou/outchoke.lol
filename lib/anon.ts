/**
 * Anon identity mapping — UNIVERSAL module (imported by the board Web
 * Worker / client tickers, so no node builtins may land here).
 *
 * Sign-in is required for every action, but PUBLIC display is opt-in:
 * anonymous receipts render a stable pseudonymous tag instead of either
 * "anon" or any handle/email fragment:
 *
 *   anon#xxxxxx = "anon#" + sha256(X user sub)[0:6]   (minted server-side,
 *   see lib/donor.ts) — stored in payload.uid ONLY when that receipt is
 *   anonymous. One account → one tag across pumps AND chokes; SQL
 *   projections resolve legacy email-mask-era receipts via dkey md5.
 */

export const ANON_ALIAS_RE = /^anon#[0-9a-f]{6}$/;

/** Pumper-profile URL for a stable anon# tag, else null (dkey profiles are
 *  linked by their own callers). '#'/-safe via percent-encoding. */
export function anonProfileHref(label: string | undefined | null): string | null {
  return ANON_ALIAS_RE.test(String(label ?? "").trim())
    ? `/u/${encodeURIComponent(label!.trim())}`
    : null;
}

/** True for legacy display junk that must never render:
 *  masked emails ("g***@gmail.com"), "anon (…)" blobs, bare hex keys. */
export function isMaskedLegacy(raw: string | undefined | null): boolean {
  const s = String(raw ?? "").trim();
  if (!s) return false;
  return s.includes("**@") || /^anon\s*\(/i.test(s) || /^[0-9a-f]{24}$/i.test(s);
}

/** Legacy-safe label off an old event payload's donor field:
 *  masked-email blobs collapse to undefined so callers fall through to
 *  uid / "anon". Real legacy nicknames pass through untouched. */
export function cleanLegacyDonor(raw: string | undefined | null): string | undefined {
  const s = String(raw ?? "").trim();
  return s && !isMaskedLegacy(s) ? s : undefined;
}
