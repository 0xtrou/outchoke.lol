import { store } from "@/lib/store";
import { SEED } from "@/lib/seed";
import type { RankedProject } from "@/lib/types";

export const dynamic = "force-dynamic";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * Embeddable rank badge (SVG) — the backlink flywheel. Founders drop this on
 * their site; it links back to their OUTCHOKE.LOL project page with a live
 * rank + USD. CDN-cached for burst traffic.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let p: RankedProject | null = null;
  try {
    await store.ensureInit();
    const all = await store.listProjects();
    p = all.find((x) => x.id === id) ?? null;
  } catch {
    const seed = SEED.find((s) => s.project.id === id);
    if (seed) {
      p = {
        ...seed.project,
        ...seed.totals,
        rank: SEED.findIndex((s) => s.project.id === id) + 1,
      };
    }
  }

  if (!p) {
    return new Response("not found", {
      status: 404,
      headers: { "Cache-Control": "public, max-age=60" },
    });
  }

  const usd = (p.usdCents / 100).toLocaleString("en-US");
  const medal = ["🥇", "🥈", "🥉"][p.rank - 1] ?? "#";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="84" viewBox="0 0 280 84" role="img" aria-label="${esc(p.name)} is ranked #${p.rank} on OUTCHOKE.LOL">
  <rect width="280" height="84" rx="12" fill="#0a0a0f"/>
  <rect x="0.5" y="0.5" width="279" height="83" rx="12" fill="none" stroke="#ccff00" stroke-opacity="0.35"/>
  <text x="16" y="34" font-size="18">${esc(p.emoji)}</text>
  <text x="44" y="32" font-family="system-ui, sans-serif" font-size="15" font-weight="800" fill="#f4f4f5" letter-spacing="-0.02em">${esc(p.name.toUpperCase())}</text>
  <text x="44" y="52" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#a1a1aa">${esc(p.domain)}</text>
  <text x="264" y="44" text-anchor="end" font-family="system-ui, sans-serif" font-size="22" font-weight="900" fill="#ccff00">$${esc(usd)}</text>
  <text x="264" y="62" text-anchor="end" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="#a1a1aa">${esc(String(medal))} #${p.rank} on OUTCHOKE.LOL</text>
</svg>`;

  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=600",
    },
  });
}
