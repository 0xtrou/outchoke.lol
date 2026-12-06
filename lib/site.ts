/**
 * Canonical site origin — single source for SEO metadata, sitemap, robots,
 * embed badges and share links. Resolution order:
 *   1. NEXT_PUBLIC_APP_URL (inlined at build; the Cloudflare deploy script sets it)
 *   2. VERCEL_PROJECT_PRODUCTION_URL (Vercel sets this automatically)
 *   3. http://localhost:3000 (local dev)
 * Never hardcodes the production domain, so a misconfigured deploy cannot
 * emit canonicals pointing at a domain it isn't served from.
 */
export const SITE_URL = (() => {
  const strip = (s: string) => s.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/+$/, "");
  const explicit = process.env.NEXT_PUBLIC_APP_URL;
  if (explicit) return `https://${strip(explicit)}`;
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) return `https://${strip(vercel)}`;
  return "http://localhost:3000";
})();
