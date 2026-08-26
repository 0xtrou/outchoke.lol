import { store } from "@/lib/store";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function clip(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

function ago(ts: number): string {
  const s = Math.max(1, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

/**
 * Static SVG twin of the reviews widget for <img> embeds (backlink via the
 * wrapping <a>, same contract as the rank badge).
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;

  let name = id;
  let rows: Awaited<ReturnType<typeof store.projectHistory>>["rows"] = [];
  try {
    await store.ensureInit();
    const board = await store.listProjects();
    const p = board.find((x) => x.id === id);
    if (p) {
      name = p.name;
      const hist = await store.projectHistory(id, 1, 2).catch(() => null);
      rows = hist?.rows ?? [];
    }
  } catch {
    /* fail open with empty card */
  }

  const rowsSvg = rows
    .slice(0, 2)
    .map((r, i) => {
      const y = 52 + i * 40;
      const who = r.twHandle ? `@${r.twHandle}` : r.handle || r.donor || "anon";
      const msg = clip(r.msg || (r.kind === "vote" ? "money talks." : "hands were thrown."), 34);
      const meta =
        r.kind === "vote"
          ? `pumped $${(r.amountCents / 100).toLocaleString("en-US")} · ${ago(r.ts)}`
          : `choked it · ${ago(r.ts)}`;
      const dot = r.kind === "vote" ? "#84cc22" : "#f87171";
      return `
  <g transform="translate(0 ${y})">
    <circle cx="18" cy="10" r="4" fill="${dot}"/>
    <text x="30" y="9" font-size="11" font-weight="700" fill="#f4f4f5">${esc(clip(who, 24))}</text>
    <text x="30" y="22" font-size="10" fill="#c8c8cf">&ldquo;${esc(msg)}&rdquo;</text>
    <text x="330" y="9" text-anchor="end" font-size="8" font-weight="800" letter-spacing="1" fill="#9b9ba4">${esc(meta.toUpperCase())}</text>
  </g>`;
    })
    .join("");

  const empty = !rows.length
    ? `<text x="170" y="70" text-anchor="middle" font-size="11" fill="#9b9ba4">no receipts yet — be the first</text>`
    : "";

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="340" height="130" viewBox="0 0 340 130" role="img" aria-label="${esc(name)} latest receipts on OUTCHOKE.LOL">
  <rect width="340" height="130" rx="16" fill="#0a0a0f"/>
  <rect x="1" y="1" width="338" height="128" rx="15" fill="none" stroke="#26262e" stroke-width="2"/>
  <text x="14" y="26" font-family="ui-sans-serif,system-ui,sans-serif" font-size="13" font-weight="900" letter-spacing="-0.5" fill="#f4f4f5">🫳 ${esc(clip(name, 20))} receipts</text>
  <text x="326" y="26" text-anchor="end" font-family="ui-sans-serif,system-ui,sans-serif" font-size="8" font-weight="900" letter-spacing="1.6" fill="#84cc22">OUTCHOKE.LOL</text>
  <line x1="14" y1="34" x2="326" y2="34" stroke="#26262e"/>
  ${rowsSvg}
  ${empty}
  <text x="170" y="122" text-anchor="middle" font-family="ui-sans-serif,system-ui,sans-serif" font-size="7.5" font-weight="900" letter-spacing="1.4" fill="#84cc22">PROOF OF WORK · LIVE ON OUTCHOKE.LOL 🫳</text>
</svg>`;

  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=600",
    },
  });
}
