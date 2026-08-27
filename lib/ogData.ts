import { headers } from "next/headers";
import { store } from "@/lib/store";
import { SEED } from "@/lib/seed";
import { SITE_URL } from "@/lib/site";
import type { Project, RankedProject, Totals } from "@/lib/types";

export interface OgData {
  project: Project | null;
  totals: Totals | undefined;
  rank: number;
  onBoard: boolean;
  logoDataUri: string | null;
  rating: { n: number; avg: number } | null;
}

/** Real site logo as data-URI for satori — raster only (SVGs here carry
 *  emoji <text> that resvg can't rasterize); misses fall back to the tile
 *  renderer, same as <Logo>'s fallback branch. */
export async function loadLogoDataUri(projectId: string): Promise<string | null> {
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    const origin = host ? `${h.get("x-forwarded-proto") ?? "http"}://${host}` : SITE_URL;
    const res = await fetch(
      `${origin}/api/logo/${encodeURIComponent(projectId)}`,
      { signal: AbortSignal.timeout(2500), next: { revalidate: 300 } }
    );
    if (!res.ok) return null;
    const type = (res.headers.get("content-type") ?? "").split(";")[0];
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/.test(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > 900_000) return null;
    return `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

/** X avatar (pbs.twimg.com) rasterized through our own /api/avatar proxy —
 *  the twitter CDN blocks arbitrary cross-origin loaders, and satori only
 *  reliably renders inline data URIs. Only image/* raster bytes pass; SVG
 *  fallbacks come back as null so the caller draws its own glyph tile. */
export async function loadAvatarDataUri(avatarUrl: string | null | undefined): Promise<string | null> {
  if (!avatarUrl || !avatarUrl.startsWith("https://pbs.twimg.com/profile_images/")) return null;
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    const origin = host ? `${h.get("x-forwarded-proto") ?? "http"}://${host}` : SITE_URL;
    const res = await fetch(
      `${origin}/api/avatar?u=${encodeURIComponent(avatarUrl)}`,
      { signal: AbortSignal.timeout(2500), next: { revalidate: 300 } }
    );
    if (!res.ok) return null;
    const type = (res.headers.get("content-type") ?? "").split(";")[0];
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/.test(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > 900_000) return null;
    return `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

export async function loadOgData(id: string): Promise<OgData> {
  // SEED identity is an ERROR fallback only — an empty board (or a missing
  // project on a live board) must render as "not on the board", not as the
  // fake seed entry (post-purge boards start truly empty).
  let project = null as OgData["project"];
  let totals: OgData["totals"] = undefined;
  let rank = 0;
  let found: RankedProject | undefined;
  try {
    const all = await store.listProjects();
    found = all.find((x) => x.id === id);
    if (found) {
      project = found;
      rank = found.rank;
      totals = {
        usdCents: found.usdCents,
        votes: found.votes,
        clicks: found.clicks,
        views: found.views,
        linkClicks: found.linkClicks,
        pumpOpens: found.pumpOpens,
      };
    }
  } catch {
    /* fetch failed — seed meta fallback keeps OG cards renderable */
    const seed = SEED.find((s) => s.project.id === id);
    if (seed) {
      project = seed.project;
      totals = seed.totals;
    }
  }
  const [logoDataUri, rating] = await Promise.all([
    project ? loadLogoDataUri(project.id) : Promise.resolve(null),
    project ? store.projectRating(project.id) : Promise.resolve({ n: 0, avg: 0 }),
  ]);
  return {
    project,
    totals,
    rank,
    onBoard: Boolean(found),
    logoDataUri,
    rating: rating.n >= 3 && rating.avg >= 1 ? { n: rating.n, avg: rating.avg } : null,
  };
}
