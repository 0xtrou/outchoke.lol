import { BASE_PATH } from "./base-path";

/**
 * Canonical site URL (origin + base path, no trailing slash) — single source for SEO metadata, sitemap, robots,
 * embed badges and share links. Resolution order:
 *   1. NEXT_PUBLIC_APP_URL (inlined at build; the Cloudflare deploy script sets it)
 *   2. VERCEL_PROJECT_PRODUCTION_URL (Vercel sets this automatically)
 *   3. http://localhost:3000 (local dev)
 * The app lives under BASE_PATH on a shared host, so SITE_URL is
 * `<origin>/outchoke`; `${SITE_URL}/receipts/1` is a full public URL.
 * Only the origin of the env value is used — the path always comes from
 * BASE_PATH, so either "https://host" or "https://host/outchoke" works.
 * Never hardcodes the production domain, so a misconfigured deploy cannot
 * emit canonicals pointing at a domain it isn't served from.
 */
export const SITE_ORIGIN = (() => {
  const host = (s: string) => s.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/[/?#].*$/, "");
  const explicit = process.env.NEXT_PUBLIC_APP_URL;
  if (explicit) return `https://${host(explicit)}`;
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) return `https://${host(vercel)}`;
  return "http://localhost:3000";
})();

export const SITE_URL = `${SITE_ORIGIN}${BASE_PATH}`;
