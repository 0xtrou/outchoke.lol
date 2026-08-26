import { store } from "@/lib/store";
import { SEED } from "@/lib/seed";
import type { RankedProject } from "@/lib/types";

export const dynamic = "force-dynamic";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const MEDALS = ["🥇", "🥈", "🥉"];
const COURT_TITLES = ["the king", "the queen", "the fool"];

/**
 * Palettes mapped from the app's canonical tokens (globals.css oklch values,
 * flattened to hex for standalone SVG). Dark = the original badge. Light
 * follows the app-wide flat-solid rule: solid fills + borders only — no
 * glow filters, no sheen overlay, no shadows.
 */
type Chrome = {
  defs: string;
  bgFill: string;
  borderStroke: string;
  innerHighlight: string;
  sheenGroup: string;
  usdFill: string;
  usdGlowAttr: string;
  nameText: string;
  domainText: string;
  statText: string;
  footLine: string;
  handStroke: string;
  brandText: string;
  brandAccent: string;
  footRight: string;
  rankThemes: { stroke: string; glow: string; fill: string; text: string }[];
  plebTheme: { stroke: string; glow: string; fill: string; text: string };
};

const DARK: Chrome = {
  defs: `<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#101016"/>
      <stop offset="0.55" stop-color="#0a0a0f"/>
      <stop offset="1" stop-color="#13131b"/>
    </linearGradient>
    <linearGradient id="sheen" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="0.5" stop-color="#ffffff" stop-opacity="0.07"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="usd" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e8ff6a"/>
      <stop offset="1" stop-color="#b8e000"/>
    </linearGradient>
    <filter id="softglow" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="4" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>`,
  bgFill: "url(#bg)",
  borderStroke: "",
  innerHighlight: `<rect x="0.5" y="0.5" width="459" height="109" rx="15.5" fill="none" stroke="#ffffff" stroke-opacity="0.06"/>`,
  sheenGroup: `<!-- moving sheen -->
  <rect width="460" height="110" rx="16" fill="url(#sheen)"/>
  <g opacity="0.5">
    <rect x="-70" y="-20" width="52" height="150" fill="#ffffff" opacity="0.05" transform="skewX(-18)">
      <animateTransform attributeName="transform" type="translate" values="-40 0; 540 0" dur="4.2s" begin="0.8s" repeatCount="indefinite" additive="sum"/>
    </rect>
    <animateTransform attributeName="transform" type="translate" values="0 0; 0 0" dur="4.2s" repeatCount="indefinite"/>
  </g>`,
  usdFill: "url(#usd)",
  usdGlowAttr: ` filter="url(#softglow)"`,
  nameText: "#fafafa",
  domainText: "#8b8b94",
  statText: "#c7c7cf",
  footLine: `<line x1="14" y1="90" x2="446" y2="90" stroke="#ffffff" stroke-opacity="0.07"/>`,
  handStroke: "#ccff00",
  brandText: "#8b8b94",
  brandAccent: "#ccff00",
  footRight: "#71717a",
  rankThemes: [
    { stroke: "#fbbf24", glow: "rgba(251,191,36,0.45)", fill: "rgba(251,191,36,0.14)", text: "#fde68a" },
    { stroke: "#cbd5e1", glow: "rgba(203,213,225,0.35)", fill: "rgba(203,213,225,0.10)", text: "#e2e8f0" },
    { stroke: "#f59e42", glow: "rgba(245,158,66,0.35)", fill: "rgba(245,158,66,0.12)", text: "#fed7aa" },
  ],
  plebTheme: { stroke: "#ccff00", glow: "rgba(204,255,0,0.22)", fill: "rgba(204,255,0,0.06)", text: "#d9f99d" },
};

const LIGHT: Chrome = {
  // flat white card on transparent, solid border — depth by contrast, never shadow
  defs: `<linearGradient id="usd" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#84cc16"/>
      <stop offset="1" stop-color="#4d7c0f"/>
    </linearGradient>`,
  bgFill: "#ffffff",
  borderStroke: `<rect x="0.5" y="0.5" width="459" height="109" rx="15.5" fill="none" stroke="#e2e2e8"/>`,
  innerHighlight: "",
  sheenGroup: "",
  usdFill: "url(#usd)",
  usdGlowAttr: "",
  nameText: "#17171c",
  domainText: "#6b6b76",
  statText: "#3f3f46",
  footLine: `<line x1="14" y1="90" x2="446" y2="90" stroke="#000000" stroke-opacity="0.08"/>`,
  handStroke: "#65a30d",
  brandText: "#6b6b76",
  brandAccent: "#65a30d",
  footRight: "#a1a1aa",
  rankThemes: [
    { stroke: "#d97706", glow: "", fill: "rgba(217,119,6,0.12)", text: "#92400e" },
    { stroke: "#64748b", glow: "", fill: "rgba(100,116,139,0.10)", text: "#334155" },
    { stroke: "#b45309", glow: "", fill: "rgba(180,83,9,0.10)", text: "#7c2d12" },
  ],
  plebTheme: { stroke: "#65a30d", glow: "", fill: "rgba(101,163,13,0.10)", text: "#3f6212" },
};

/**
 * Embeddable rank badge (SVG) — the backlink flywheel. Founders drop this on
 * their site; it links back to their OUTCHOKE.LOL project page. Metal rank
 * pill + court title + live stats strip, matching the in-app podium badges.
 * Pure inline SVG (no remote sub-resources) so it survives strict CSPs and
 * email/GitHub proxying; SMIL shimmer runs wherever SVG animation does.
 * ?theme=light|dark selects the palette (default dark). CDN-cached.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const theme = new URL(req.url).searchParams.get("theme") === "light" ? LIGHT : DARK;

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

  const usd = `$${(p.usdCents / 100).toLocaleString("en-US")}`;
  const views = p.views ?? 0;
  const links = p.linkClicks ?? 0;
  const pumps = p.pumpOpens ?? 0;
  const score = p.clicks * 3 + views + links + pumps;

  const podium = p.rank >= 1 && p.rank <= 3;
  const t = podium ? theme.rankThemes[p.rank - 1] : theme.plebTheme;
  const medal = podium ? MEDALS[p.rank - 1] : "🏅";
  const title = podium ? COURT_TITLES[p.rank - 1] : "the wave";
  const mono = esc(p.name.charAt(0).toUpperCase());

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="460" height="110" viewBox="0 0 460 110" role="img" aria-label="${esc(p.name)} is ranked #${p.rank} on OUTCHOKE.LOL">
  <defs>
    ${theme.defs}
  </defs>

  <rect width="460" height="110" rx="16" fill="${theme.bgFill}"/>
  <rect x="0.5" y="0.5" width="459" height="109" rx="15.5" fill="none" stroke="${t.stroke}" stroke-opacity="0.35"/>
  ${theme.innerHighlight}

  ${theme.sheenGroup}

  <!-- monogram tile -->
  <rect x="14" y="14" width="34" height="34" rx="9" fill="${t.fill}" stroke="${t.stroke}" stroke-opacity="0.45"/>
  <text x="31" y="37" text-anchor="middle" font-family="system-ui, sans-serif" font-size="17" font-weight="900" fill="${t.text}">${mono}</text>

  <!-- identity -->
  <text x="58" y="29" font-family="system-ui, sans-serif" font-size="15" font-weight="800" fill="${theme.nameText}" letter-spacing="-0.02em">${esc(p.name.toUpperCase())}</text>
  <text x="58" y="44" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="${theme.domainText}">${esc(p.domain)}</text>

  <!-- rank pill -->
  <rect x="358" y="14" width="88" height="34" rx="17" fill="${t.fill}" stroke="${t.stroke}" stroke-opacity="0.55"${t.glow ? ` style="filter: drop-shadow(0 0 6px ${t.glow})"` : ""}/>
  <text x="376" y="32" font-size="13">${medal}</text>
  <text x="394" y="31" font-family="system-ui, sans-serif" font-size="13" font-weight="900" fill="${t.text}">#${p.rank}</text>
  <text x="402" y="43" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="8.5" font-style="italic" fill="${t.text}" fill-opacity="0.85">${esc(title)}</text>

  <!-- usd -->
  <text x="16" y="78"${theme.usdGlowAttr} font-family="system-ui, sans-serif" font-size="22" font-weight="900" fill="${theme.usdFill}" letter-spacing="-0.02em">${esc(usd)}</text>

  <!-- stat strip -->
  <text x="446" y="77" text-anchor="end" font-family="system-ui, sans-serif" font-size="10" font-weight="700" fill="${theme.statText}">🚀 ${p.votes.toLocaleString("en-US")} · 🫳 ${p.clicks.toLocaleString("en-US")} · 👁 ${views.toLocaleString("en-US")} · 🔍 ${(p.searches ?? 0).toLocaleString("en-US")} · 🫱 ${score.toLocaleString("en-US")}</text>

  <!-- footer -->
  ${theme.footLine}
  <g transform="translate(14,94.5) scale(0.42)" fill="none" stroke="${theme.handStroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2"/>
    <path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2"/>
    <path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8"/>
    <path d="m7 15-1.76-1.76a2 2 0 0 0-2.83 2.82l3.6 3.6C7.5 21.14 9.2 22 12 22h2a8 8 0 0 0 8-8V7a2 2 0 0 0-2-2a2 2 0 0 0-2 2v4"/>
  </g>
  <text x="27" y="103" font-family="system-ui, sans-serif" font-size="8.5" font-weight="800" fill="${theme.brandText}" letter-spacing="0.06em">OUTCHOKE<tspan fill="${theme.brandAccent}">.LOL</tspan></text>
  <text x="446" y="103" text-anchor="end" font-family="system-ui, sans-serif" font-size="8" font-weight="700" fill="${theme.footRight}">ranked by real dollars pumped</text>
</svg>`;

  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=600",
    },
  });
}
