export const dynamic = "force-dynamic";

const MAX_BYTES = 512 * 1024;
const FETCH_TIMEOUT_MS = 4000;

/** Hard host+path whitelist — same contract as the session layer: identity
 *  images may only ever come from X profile_images, never arbitrary hosts. */
function allowedXAvatar(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.hostname !== "pbs.twimg.com") return null;
  // /profile_images/<id>/<name>[_size][.<ext>] — optional :size suffix stripped
  const m = /^\/profile_images\/[A-Za-z0-9_/.\-]+?\.(jpg|jpeg|png|webp|gif)(:[A-Za-z0-9_]+)?$/.exec(
    u.pathname
  );
  if (!m || u.pathname.split("/").includes("..")) return null;
  return `${u.origin}${u.pathname}`;
}

/** Guaranteed visual: neutral glyph tile when x.com refuses every fetch —
 *  mirrors the logo proxy so consumers never see a 404/empty box. */
function fallbackSvg(): Response {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <rect width="128" height="128" rx="64" fill="rgba(255,255,255,0.06)"/>
  <g fill="none" stroke="#ccff00" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="64" cy="52" r="18"/>
    <path d="M32 108a32 32 0 0 1 64 0"/>
  </g>
</svg>`;
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      // short cache — retry the real avatar soon, don't pin the fallback
      "Cache-Control": "public, max-age=300, s-maxage=300",
    },
  });
}

/**
 * X avatar proxy: serves https://pbs.twimg.com/profile_images/* through our
 * origin — Twitter's CDN blocks/hangs on arbitrary cross-origin loaders, so
 * embedding surfaces (OG images, embed widgets) fetch this instead of the raw
 * pbs.twimg.com URL. Never 404s: failures get the brand glyph tile.
 */
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("u") ?? "";
  const src = allowedXAvatar(raw);
  if (!src) return fallbackSvg();

  try {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), FETCH_TIMEOUT_MS);
    const res = await fetch(src, {
      signal: ac.signal,
      cache: "no-store",
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; outchoke.lol-crawler)",
        Referer: "https://x.com/",
      },
    });
    clearTimeout(timer);
    if (!res.ok) return fallbackSvg();
    const ctype = res.headers.get("content-type") ?? "";
    if (!/^image\/(jpeg|jpg|png|webp|gif)\b/.test(ctype)) return fallbackSvg();
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > MAX_BYTES) return fallbackSvg();
    return new Response(buf, {
      headers: {
        "Content-Type": ctype,
        "Cache-Control": "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch {
    return fallbackSvg();
  }
}
