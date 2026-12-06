/**
 * Anon identity mapping — UNIVERSAL module (imported by the board Web
 * Worker / client tickers, so no node builtins may land here).
 *
 * Sign-in is required for every action, but PUBLIC display is opt-in:
 * anonymous receipts render a stable pseudonymous tag instead of either
 * "anon" or any handle/email fragment:
 *
 *   anon#xxxxxx = "anon#" + sha256(account sub)[0:6]   (minted server-side,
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

/** Public identity namespace: `@handle` as stamped on opted-in receipts.
 *  Profile URL drops the @ — /u/_trou3 — the page/API accept both forms. */
export const HANDLE_KEY_RE = /^@?[A-Za-z0-9_]{1,15}$/;

export function handleKey(label: string | undefined | null): string | null {
  const s = String(label ?? "").trim();
  if (!s.startsWith("@")) return null;
  return HANDLE_KEY_RE.test(s) ? s.slice(1) : null;
}

/** Pumper-profile URL for an opted-in @handle label, else null. */
export function handleProfileHref(label: string | undefined | null): string | null {
  const h = handleKey(label);
  return h ? `/u/${h}` : null;
}
