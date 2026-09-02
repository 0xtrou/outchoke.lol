import { toPower } from "@/lib/power";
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
const COURT_TITLES = ["the king", "the queen", "the knight"];
const STAR_PATH =
  '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 1 1.597-1.16z"/>';

/**
 * Palettes mapped from the app's canonical tokens (globals.css oklch values,
 * flattened to hex for standalone SVG). Dark = glowing metal with SMIL shimmer
 * + breathing halo (mirrors `.medal` in globals.css). Light follows the
 * app-wide flat-solid rule: gradients/fills + crisp borders only — no glow
 * filters, no halo, no shadows; the shimmer sweep stays (same as in-app).
 */
type Metal = {
  /** 4-stop diagonal ramp — light/dark alternation reads as brushed metal */
  grad?: [string, string, string, string];
  ring: string;
  /** engraved foreground ON the metal pill (icon + rank number + title) */
  ink: string;
  /** RANK cell accent on the card background */
  accent: string;
  /** translucent chip fill for non-podium (the wave) pills */
  chipFill?: string;
  /** breathing halo behind the pill (dark theme only) */
  halo: string | null;
};

type Chrome = {
  dark: boolean;
  defs: string;
  bgFill: string;
  borderStroke: string;
  innerHighlight: string;
  sheenGroup: string;
  powerFill: string;
  powerGlowAttr: string;
  nameText: string;
  domainText: string;
  statText: string;
  footLine: string;
  handStroke: string;
  brandText: string;
  brandAccent: string;
  footRight: string;
  metals: Metal[];
  wave: Metal;
};

const DARK: Chrome = {
  dark: true,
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
    <linearGradient id="pw" x1="0" y1="0" x2="0" y2="1">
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
  powerFill: "url(#pw)",
  powerGlowAttr: ` filter="url(#softglow)"`,
  nameText: "#fafafa",
  domainText: "#8b8b94",
  statText: "#c7c7cf",
  footLine: `<line x1="14" y1="172" x2="446" y2="172" stroke="#ffffff" stroke-opacity="0.07"/>`,
  handStroke: "#ccff00",
  brandText: "#8b8b94",
  brandAccent: "#ccff00",
  footRight: "#71717a",
  metals: [
    { grad: ["#fffbeb", "#fbbf24", "#b45309", "#78350f"], ring: "#fde68a", ink: "#451a03", accent: "#fde68a", halo: "rgba(251,191,36,0.55)" },
    { grad: ["#ffffff", "#cbd5e1", "#64748b", "#334155"], ring: "#e2e8f0", ink: "#1e293b", accent: "#e2e8f0", halo: "rgba(203,213,225,0.45)" },
    { grad: ["#ffedd5", "#fb923c", "#c2410c", "#7c2d12"], ring: "#fdba74", ink: "#431407", accent: "#fed7aa", halo: "rgba(249,115,22,0.45)" },
  ],
  wave: { grad: ["#ccff00", "#a3e635", "#65a30d", "#3f6212"], ring: "#ccff00", ink: "#ecfccb", accent: "#d9f99d", halo: "rgba(204,255,0,0.22)", chipFill: "rgba(204,255,0,0.07)" },
};

const LIGHT: Chrome = {
  dark: false,
  // flat white card on transparent, solid border — depth by contrast, never shadow
  defs: `<linearGradient id="pw" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#84cc16"/>
      <stop offset="1" stop-color="#4d7c0f"/>
    </linearGradient>`,
  bgFill: "#ffffff",
  borderStroke: `<rect x="0.5" y="0.5" width="459" height="191" rx="15.5" fill="none" stroke="#e2e2e8"/>`,
  innerHighlight: "",
  sheenGroup: "",
  powerFill: "url(#pw)",
  powerGlowAttr: "",
  nameText: "#17171c",
  domainText: "#6b6b76",
  statText: "#3f3f46",
  footLine: `<line x1="14" y1="172" x2="446" y2="172" stroke="#000000" stroke-opacity="0.08"/>`,
  handStroke: "#65a30d",
  brandText: "#6b6b76",
  brandAccent: "#65a30d",
  footRight: "#a1a1aa",
  metals: [
    { grad: ["#fef3c7", "#fbbf24", "#d97706", "#92400e"], ring: "#92400e", ink: "#451a03", accent: "#b45309", halo: null },
    { grad: ["#f8fafc", "#e2e8f0", "#94a3b8", "#475569"], ring: "#475569", ink: "#1e293b", accent: "#475569", halo: null },
    { grad: ["#ffedd5", "#fdba74", "#ea580c", "#9a3412"], ring: "#7c2d12", ink: "#7c2d12", accent: "#9a3412", halo: null },
  ],
  wave: { ring: "#65a30d", ink: "#3f6212", accent: "#3f6212", chipFill: "rgba(101,163,13,0.08)", halo: null },
};

const PILL = { x: 358, y: 14, w: 88, h: 34 };

/** Metal ramp gradients (m0..m2), pill bevel, sweep band and halo filter. */
const metalDefs = (theme: Chrome): string => {
  const grads = theme.metals
    .map(
      (m, i) =>
        `<linearGradient id="m${i}" x1="0" y1="0" x2="0.7" y2="1">
      <stop offset="0" stop-color="${m.grad![0]}"/>
      <stop offset="0.32" stop-color="${m.grad![1]}"/>
      <stop offset="0.62" stop-color="${m.grad![2]}"/>
      <stop offset="1" stop-color="${m.grad![3]}"/>
    </linearGradient>`
    )
    .join("\n");
  return `${grads}
    <linearGradient id="pbevel" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="${theme.dark ? "0.5" : "0.6"}"/>
      <stop offset="0.45" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="0.7" stop-color="#000000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000000" stop-opacity="${theme.dark ? "0.28" : "0.14"}"/>
    </linearGradient>
    <linearGradient id="shim" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="0.5" stop-color="#ffffff" stop-opacity="0.55"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="pillclip"><rect x="${PILL.x}" y="${PILL.y}" width="${PILL.w}" height="${PILL.h}" rx="17"/></clipPath>
    <filter id="halo" x="-90%" y="-140%" width="280%" height="380%"><feGaussianBlur stdDeviation="6"/></filter>`;
};

/**
 * The rank badge — a real metal medal chip mirroring the app's `.medal`
 * treatment: brushed-metal gradient, white top bevel + dark bottom shade,
 * engraved icon/number ink, 3.8s shimmer sweep inside a clip, dark-only
 * breathing halo (globals.css `medal-glow`) and floating crown on #1.
 * Non-podium = translucent acid chip with gradient rank number.
 */
const rankPill = (theme: Chrome, m: Metal, podium: boolean, rank: number, title: string): string => {
  const { x, y, w, h } = PILL;
  const numSize = rank > 99 ? 12 : 15;

  const fill = podium ? `url(#m${rank - 1})` : m.chipFill ?? "transparent";
  const ringOp = podium ? (theme.dark ? 0.9 : 1) : theme.dark ? 0.6 : 0.9;
  const iconStroke = podium ? m.ink : theme.dark ? "#ccff00" : "#65a30d";
  const iconPaths = podium ? MEDAL_PATHS[rank - 1] : STAR_PATH;
  const numFill = podium ? m.ink : "url(#pw)";

  const crownFloat =
    podium && rank === 1
      ? `<animateTransform attributeName="transform" type="translate" values="0 0;0 -2;0 0" dur="2.6s" repeatCount="indefinite"/>`
      : "";
  const glowBg =
    theme.dark && m.halo
      ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="17" fill="${m.halo}" filter="url(#halo)">
      <animate attributeName="opacity" values="0.35;0.85;0.35" dur="3.2s" repeatCount="indefinite"/>
    </rect>`
      : "";

  return `${glowBg}
  <!-- metal rank pill -->
  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="17" fill="${fill}" stroke="${m.ring}" stroke-opacity="${ringOp}" stroke-width="${podium ? 1.5 : 1}"/>
  <g clip-path="url(#pillclip)">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="17" fill="url(#pbevel)"/>
    <g transform="skewX(-15)">
      <rect x="${x - 40}" y="${y - 4}" width="26" height="${h + 8}" fill="url(#shim)" opacity="${podium ? 0.9 : 0.35}">
        <animateTransform attributeName="transform" type="translate" values="-60 0;190 0" dur="3.8s" begin="1s" repeatCount="indefinite"/>
      </rect>
    </g>
  </g>
  ${crownFloat ? `<g>${crownFloat}` : ""}
    <g transform="translate(${x + 9},${y + 7}) scale(0.8333)" fill="none" stroke="${iconStroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${iconPaths}</g>
  ${crownFloat ? "</g>" : ""}
  <text x="416" y="${y + 18}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="${numSize}" font-weight="900" fill="${numFill}" letter-spacing="-0.02em">#${rank}</text>
  <text x="402" y="${y + 29}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="8.5" font-style="italic" fill="${m.ink}" fill-opacity="0.85">${esc(title)}</text>`;
};

/**
 * Embeddable rank badge (SVG) — the backlink flywheel. Founders drop this on
 * their site; it links back to their OUTCHOKE.LOL project page. Metal medal
 * chip (brushed gradient + bevel + engraved ink; shimmer/halo mirror the
 * app's `.medal` CSS) + court title + hero USD + a 3x2 stat-block grid
 * (PUMPS CHOKES VIEWS / SEARCHES SCORE RANK), matching the in-app podium
 * badges. Pure inline SVG (no remote sub-resources) so it survives strict
 * CSPs and email/GitHub proxying; SMIL runs wherever SVG animation does.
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

  const power = toPower(p.usdCents).toLocaleString("en-US");
  const views = p.views ?? 0;
  const links = p.linkClicks ?? 0;
  const pumps = p.pumpOpens ?? 0;
  // POWER + weighted engagement — mirrors board_v3's es and the score tiles
  const score = toPower(p.usdCents) + p.clicks * 3 + views + links + pumps;

  const podium = p.rank >= 1 && p.rank <= 3;
  const m = podium ? theme.metals[p.rank - 1] : theme.wave;
  const title = podium ? COURT_TITLES[p.rank - 1] : "the wave";
  const mono = esc(p.name.charAt(0).toUpperCase());
  const pill = rankPill(theme, m, podium, p.rank, title);
  // logo tile picks up the medal's ring for a matched set
  const tileFill = podium && theme.dark ? "rgba(255,255,255,0.04)" : podium ? "#f8f8f7" : m.chipFill;

  const stats: { v: string; label: string; accent?: string }[] = [
    { v: p.votes.toLocaleString("en-US"), label: "PUMPS" },
    { v: p.clicks.toLocaleString("en-US"), label: "CHOKES" },
    { v: views.toLocaleString("en-US"), label: "VIEWS" },
    { v: (p.searches ?? 0).toLocaleString("en-US"), label: "SEARCHES" },
    { v: score.toLocaleString("en-US"), label: "SCORE" },
    { v: `#${p.rank}`, label: "RANK", accent: m.accent },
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
    ${metalDefs(theme)}
  </defs>

  <rect width="460" height="192" rx="16" fill="${theme.bgFill}"/>
  ${
    podium
      ? `<rect x="0.5" y="0.5" width="459" height="191" rx="15.5" fill="none" stroke="${m.ring}" stroke-opacity="${theme.dark ? "0.45" : "1"}" stroke-width="${theme.dark ? "1" : "1.25"}"/>`
      : `<rect x="0.5" y="0.5" width="459" height="191" rx="15.5" fill="none" stroke="${theme.dark ? "#ccff00" : "#e2e2e8"}" stroke-opacity="${theme.dark ? "0.35" : "1"}"/>`
  }
  ${theme.innerHighlight}

  ${theme.sheenGroup}

  <!-- brand tile: the project's REAL favicon/logo, monogram fallback -->
  <rect x="14" y="14" width="34" height="34" rx="9" fill="${tileFill}" stroke="${m.ring}" stroke-opacity="0.45"/>
  ${
    logoDataUri
      ? `<image x="18" y="18" width="26" height="26" preserveAspectRatio="xMidYMid meet" href="${logoDataUri}"/>`
      : `<text x="31" y="37" text-anchor="middle" font-family="system-ui, sans-serif" font-size="17" font-weight="900" fill="${m.accent}">${mono}</text>`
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

  <!-- rank pill: metal medal chip -->
  ${pill}

  <!-- usd hero -->
  <text x="16" y="84"${theme.powerGlowAttr} font-family="system-ui, sans-serif" font-size="24" font-weight="900" fill="${theme.powerFill}" letter-spacing="-0.02em">${esc(power)}</text>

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
  <text x="446" y="185" text-anchor="end" font-family="system-ui, sans-serif" font-size="8" font-weight="700" fill="${theme.footRight}">ranked by pump totals · informational only, not investment advice</text>
</svg>`;

  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=600",
    },
  });
}
