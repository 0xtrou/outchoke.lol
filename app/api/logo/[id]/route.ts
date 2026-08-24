import { store } from "@/lib/store";
import { SEED } from "@/lib/seed";

export const dynamic = "force-dynamic";

const MAX_BYTES = 200 * 1024;
const FETCH_TIMEOUT_MS = 4000;

function domainFor(id: string): string | null {
  const seed = SEED.find((s) => s.project.id === id);
  if (seed) return seed.project.domain;
  return /^[a-z0-9][a-z0-9-]{0,30}\.lol$/.test(id) ? id : null;
}

/**
 * Product logo proxy: serves the site's favicon (Google s2, 128px, with a
 * direct /favicon.ico fallback) through our origin — keeps the CSP strict
 * (img-src 'self') and lets the CDN cache logos for a day so launch traffic
 * never hammers anyone.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let domain: string | null = null;
  try {
    await store.ensureInit();
    if (await store.projectExists(id)) domain = domainFor(id);
  } catch {
    domain = domainFor(id);
  }
  if (!domain) return new Response("not found", { status: 404 });

  const sources = [
    `https://www.google.com/s2/favicons?domain=${domain}&sz=128`,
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
  return new Response("logo unavailable", { status: 404 });
}
