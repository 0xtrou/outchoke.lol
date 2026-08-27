import { store } from "@/lib/store";
import { SEED } from "@/lib/seed";
import { loadLogoDataUri } from "@/lib/ogData";
import type { RankedProject } from "@/lib/types";

export const dynamic = "force-dynamic";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const MEDAL_PATHS = [
  '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.735H5.81a1 1 0 0 1-.957-.735L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>',
  '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
  '<path d="M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15"/><circle cx="12" cy="17" r="5"/><path d="M12 18v-2h-.5"/>',
];
const MEDAL_SVG = (rank: number, stroke: string) =>
  `<svg x="372" y="19" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${
    MEDAL_PATHS[Math.min(Math.max(rank, 1), 3) - 1]
  }</svg>`;
const COURT_TITLES = ["the king", "the queen", "the knight"];
const STAR_PATH =
  '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 1 1.597-1.16z"/>';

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
  innerHighlight: `<rect x="0.5" y="0.5" width="459" height="191" rx="15.5" fill="none" stroke="#ffffff" stroke-opacity="0.06"/>`,
  sheenGroup: `<!-- moving sheen -->
  <rect width="460" height="192" rx="16" fill="url(#sheen)"/>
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
  footLine: `<line x1="14" y1="172" x2="446" y2="172" stroke="#ffffff" stroke-opacity="0.07"/>`,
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
  borderStroke: `<rect x="0.5" y="0.5" width="459" height="191" rx="15.5" fill="none" stroke="#e2e2e8"/>`,
  innerHighlight: "",
  sheenGroup: "",
  usdFill: "url(#usd)",
  usdGlowAttr: "",
  nameText: "#17171c",
  domainText: "#6b6b76",
  statText: "#3f3f46",
  footLine: `<line x1="14" y1="172" x2="446" y2="172" stroke="#000000" stroke-opacity="0.08"/>`,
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
 * pill + court title + hero USD + a 3x2 stat-block grid (PUMPS CHOKES VIEWS /
 * SEARCHES SCORE RANK), matching the in-app podium badges. Pure inline SVG
 * (no remote sub-resources) so it survives strict CSPs and email/GitHub
 * proxying; SMIL shimmer runs wherever SVG animation does.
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

  const [logoDataUri, rating] = await Promise.all([
    loadLogoDataUri(id).catch(() => null),
    store.projectRating(id),
  ]);
  // stars ride only once a few receipts back them — same n>=3 bar as /details
  const rated = rating.n >= 3 && rating.avg >= 1;

  const usd = (p.usdCents / 100).toLocaleString("en-US");
  const views = p.views ?? 0;
  const links = p.linkClicks ?? 0;
  const pumps = p.pumpOpens ?? 0;
  const score = p.clicks * 3 + views + links + pumps;

  const podium = p.rank >= 1 && p.rank <= 3;
  const t = podium ? theme.rankThemes[p.rank - 1] : theme.plebTheme;
  const title = podium ? COURT_TITLES[p.rank - 1] : "the wave";
  const mono = esc(p.name.charAt(0).toUpperCase());

  const stats: { v: string; label: string; accent?: string }[] = [
    { v: p.votes.toLocaleString("en-US"), label: "PUMPS" },
    { v: p.clicks.toLocaleString("en-US"), label: "CHOKES" },
    { v: views.toLocaleString("en-US"), label: "VIEWS" },
    { v: (p.searches ?? 0).toLocaleString("en-US"), label: "SEARCHES" },
    { v: score.toLocaleString("en-US"), label: "SCORE" },
    { v: `#${p.rank}`, label: "RANK", accent: t.text },
  ];
  const COLS = [16, 164, 312];
  const cell = (c: (typeof stats)[number], x: number, vy: number) =>
    `<text x="${x}" y="${vy}" font-family="system-ui, sans-serif" font-size="14" font-weight="900" fill="${c.accent ?? theme.nameText}" letter-spacing="-0.01em">${esc(c.v)}</text>
   <text x="${x}" y="${vy + 13}" font-family="system-ui, sans-serif" font-size="7.5" font-weight="700" fill="${theme.statText}" letter-spacing="0.1em">${esc(c.label)}</text>`;
  const grid = stats
    .map((c, i) => cell(c, COLS[i % 3], i < 3 ? 114 : 150))
    .join("\n  ");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="460" height="192" viewBox="0 0 460 192" role="img" aria-label="${esc(p.name)} is ranked #${p.rank} on OUTCHOKE.LOL">
  <defs>
    ${theme.defs}
  </defs>

  <rect width="460" height="192" rx="16" fill="${theme.bgFill}"/>
  <rect x="0.5" y="0.5" width="459" height="191" rx="15.5" fill="none" stroke="${t.stroke}" stroke-opacity="0.35"/>
  ${theme.innerHighlight}

  ${theme.sheenGroup}

  <!-- brand tile: the project's REAL favicon/logo, monogram fallback -->
  <rect x="14" y="14" width="34" height="34" rx="9" fill="${t.fill}" stroke="${t.stroke}" stroke-opacity="0.45"/>
  ${
    logoDataUri
      ? `<image x="18" y="18" width="26" height="26" preserveAspectRatio="xMidYMid meet" href="${logoDataUri}"/>`
      : `<text x="31" y="37" text-anchor="middle" font-family="system-ui, sans-serif" font-size="17" font-weight="900" fill="${t.text}">${mono}</text>`
  }

  <!-- identity -->
  <text x="58" y="29" font-family="system-ui, sans-serif" font-size="15" font-weight="800" fill="${theme.nameText}" letter-spacing="-0.02em">${esc(p.name.toUpperCase())}</text>
  <text x="58" y="44" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="${theme.domainText}">${esc(p.domain)}</text>
  ${
    rated
      ? `<g>${Array.from({ length: 5 }, (_, i) =>
          `<svg x="${58 + i * 11}" y="49" width="9" height="9" viewBox="0 0 24 24" fill="${i < Math.round(rating.avg) ? "#fbbf24" : "none"}" stroke="${i < Math.round(rating.avg) ? "#fbbf24" : theme.domainText}" stroke-opacity="${i < Math.round(rating.avg) ? "1" : "0.55"}" stroke-width="1.8" stroke-linejoin="round">${STAR_PATH}</svg>`
        ).join("")}</g>
  <text x="116" y="57" font-family="system-ui, sans-serif" font-size="9" font-weight="800" fill="${theme.nameText}">${rating.avg.toFixed(1)} · ${rating.n.toLocaleString("en-US")} ratings</text>`
      : ""
  }

  <!-- rank pill -->
  <rect x="358" y="14" width="88" height="34" rx="17" fill="${t.fill}" stroke="${t.stroke}" stroke-opacity="0.55"${t.glow ? ` style="filter: drop-shadow(0 0 6px ${t.glow})"` : ""}/>
  ${MEDAL_SVG(podium ? p.rank : 0, t.stroke)}
  <text x="394" y="31" font-family="system-ui, sans-serif" font-size="13" font-weight="900" fill="${t.text}">#${p.rank}</text>
  <text x="402" y="43" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="8.5" font-style="italic" fill="${t.text}" fill-opacity="0.85">${esc(title)}</text>

  <!-- usd hero -->
  <text x="16" y="84"${theme.usdGlowAttr} font-family="system-ui, sans-serif" font-size="24" font-weight="900" fill="${theme.usdFill}" letter-spacing="-0.02em">${esc(usd)}</text>

  <!-- stats grid 3x2 -->
  ${grid}

  <!-- footer -->
  ${theme.footLine}
  <g transform="translate(14,176.5) scale(0.42)" fill="none" stroke="${theme.handStroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2"/>
    <path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2"/>
    <path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8"/>
    <path d="m7 15-1.76-1.76a2 2 0 0 0-2.83 2.82l3.6 3.6C7.5 21.14 9.2 22 12 22h2a8 8 0 0 0 8-8V7a2 2 0 0 0-2-2a2 2 0 0 0-2 2v4"/>
  </g>
  <text x="27" y="185" font-family="system-ui, sans-serif" font-size="8.5" font-weight="800" fill="${theme.brandText}" letter-spacing="0.06em">OUTCHOKE<tspan fill="${theme.brandAccent}">.LOL</tspan></text>
  <text x="446" y="185" text-anchor="end" font-family="system-ui, sans-serif" font-size="8" font-weight="700" fill="${theme.footRight}">ranked by pump totals</text>
</svg>`;

  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=600",
    },
  });
}
