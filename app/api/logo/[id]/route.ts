import { SEED } from "@/lib/seed";
import { normalizeDomain } from "@/lib/validate";

export const dynamic = "force-dynamic";

const MAX_BYTES = 200 * 1024;
const FETCH_TIMEOUT_MS = 4000;

function domainFor(id: string): string | null {
  const seed = SEED.find((s) => s.project.id === id);
  if (seed) return seed.project.domain;
  return normalizeDomain(id);
}

/** Guaranteed visual: brand-glyph tile SVG when every favicon source fails
 *  (dead domains, blocked egress). A 404 here leaves an empty glass box. */
function fallbackSvg(domain: string): Response {
  const label = domain.replace(/\.[a-z.]+$/, "").slice(0, 12);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <rect width="128" height="128" rx="36" fill="rgba(255,255,255,0.06)"/>
  <g fill="none" stroke="#ccff00" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" transform="translate(34 30) scale(2.5)">
    <path d="M18 11V6a2 2 0 0 0-4 0v5"/>
    <path d="M14 10V4a2 2 0 0 0-4 0v2"/>
    <path d="M10 10.5V6a2 2 0 0 0-4 0v8"/>
    <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>
  </g>
  <text x="64" y="118" font-size="16" font-family="monospace" fill="rgba(255,255,255,0.55)" text-anchor="middle">${label}</text>
</svg>`;
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      // short cache — retry the real favicon soon, don't pin the fallback
      "Cache-Control": "public, max-age=300, s-maxage=300",
    },
  });
}

/**
 * Product logo proxy: serves the site's favicon (Google s2 128px →
 * DuckDuckGo ip3 → direct /favicon.ico) through our origin — keeps the CSP
 * strict (img-src 'self') and lets the CDN cache logos so launch traffic
 * never hammers anyone. Never 404s: dead domains get the brand tile.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  // Any pattern-valid domain works — logos must preview in the submit
  // form BEFORE the project exists on the board.
  const domain = domainFor(id);
  if (!domain) return fallbackSvg("???");

  const sources = [
    `https://www.google.com/s2/favicons?domain=${domain}&sz=128`,
    `https://icons.duckduckgo.com/ip3/${domain}.ico`,
    `https://${domain}/favicon.ico`,
  ];

  for (const src of sources) {
    try {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), FETCH_TIMEOUT_MS);
      const res = await fetch(src, { signal: ac.signal, cache: "no-store" });
      clearTimeout(timer);
      if (!res.ok) continue;
      const ctype = res.headers.get("content-type") ?? "";
      if (!ctype.startsWith("image/")) continue;
      const buf = new Uint8Array(await res.arrayBuffer());
      if (buf.length === 0 || buf.length > MAX_BYTES) continue;
      return new Response(buf, {
        headers: {
          "Content-Type": ctype,
          "Cache-Control": "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
        },
      });
    } catch {
      /* try next source */
    }
  }
  console.warn("[logo] all sources failed:", domain);
  return fallbackSvg(domain);
}
