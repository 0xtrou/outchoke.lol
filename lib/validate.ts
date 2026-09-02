import { PROJECT_ICON_KEYS, type ProjectIconKey } from "./icons";

/** Input sanitizers — applied server-side before anything touches storage. */

// Any real-looking hostname: labels, any TLD, any depth.
const HOST_RE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;

// Common public suffixes where the "root" is the last THREE labels. Small
// curated list — enough for the long tail of submits without shipping a
// full PSL.
const MULTI_SUFFIXES = new Set([
  "co.uk", "org.uk", "ac.uk", "gov.uk",
  "com.au", "net.au", "org.au",
  "co.nz", "org.nz",
  "com.br", "com.mx", "com.ar",
  "co.jp", "or.jp", "ne.jp",
  "co.kr", "or.kr",
  "com.cn", "net.cn", "org.cn",
  "com.tr", "com.tw", "com.hk",
  "co.za", "com.sg", "co.in", "com.pk", "com.ph", "com.vn",
]);

/** Extract the ROOT (registrable) domain: "www.app.foo.co.uk" → "foo.co.uk". */
export function rootDomain(host: string): string | null {
  const labels = host.split(".").filter(Boolean);
  if (labels.length < 2) return null;
  const last2 = labels.slice(-2).join(".");
  if (labels.length >= 3 && MULTI_SUFFIXES.has(last2)) {
    return labels.slice(-3).join(".");
  }
  return last2;
}

/**
 * Normalize any user-supplied domain-ish string to a root domain, or null.
 * Strips scheme/path/port/query, lowercases, drops "www.", reduces subdomains
 * to the registrable root — the board lists ROOT domains only, uniquely.
 */
export function normalizeDomain(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^[a-z0-9_-]+@/, "") // mailto-ish junk
    .replace(/\/.*$/, "")
    .replace(/[:?].*$/, "")
    .replace(/^www\./, "");
  if (!HOST_RE.test(s)) return null;
  // IP literals are never listable projects — and never server-fetch targets
  // (crawl proxy). Kills 127.0.0.1, 169.254.169.254, 10.0.0.0/8 etc.
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(s)) return null;
  if (s.includes(":") || s.startsWith("[")) return null; // ipv6 shapes
  return rootDomain(s);
}

/** Back-compat name: returns the normalized ROOT domain or null. */
export function validDomain(raw: unknown): string | null {
  return normalizeDomain(raw);
}

const PICTOGRAPH_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2B00}-\u{2BFF}]/gu;

/** Strips pictographic emoji from free text that reaches public surfaces. */
export function stripEmoji(raw: unknown): string {
  return typeof raw === "string" ? raw.replace(PICTOGRAPH_RE, "") : "";
}

export function sanitizeName(raw: unknown): string {
  if (typeof raw !== "string") return "anon";
  const s = raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(PICTOGRAPH_RE, "")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, 20);
  return s || "anon";
}

export function sanitizeTagline(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const s = raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, 80);
  return s;
}

export function validProjectIcon(raw: unknown): ProjectIconKey {
  if (typeof raw !== "string") return "package";
  const key = raw.trim();
  return (PROJECT_ICON_KEYS as readonly string[]).includes(key) ? (key as ProjectIconKey) : "package";
}

export function sanitizeClientId(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const s = raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40);
  return s;
}

/** X avatar → same-origin /api/avatar proxy. CSP is img-src 'self' data: —
 *  raw pbs.twimg.com URLs are blocked in the browser, so every <img> surface
 *  goes through the proxy handler (which re-validates the host server-side).
 *  Non-X legacy avatars pass through untouched. */
export function xAvatarSrc(url: string | null | undefined): string {
  if (!url) return "";
  return url.startsWith("https://pbs.twimg.com/profile_images/")
    ? `/api/avatar?u=${encodeURIComponent(url)}`
    : url;
}
