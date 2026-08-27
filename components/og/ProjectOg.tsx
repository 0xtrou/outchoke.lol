import type { Project, Totals } from "@/lib/types";
import { COURT_TITLES } from "@/components/RankBadge";
import { HAND_URI } from "@/lib/brand-image";
import { OG_FAMILY } from "@/lib/og-font";

export const OG_SIZE = { width: 1200, height: 630 };

const ZINC = "#a1a1aa";
const LIME = "#ccff00";
const HOT = "#ff2e78";
const INK = "#060608";

/** lucide icon vectors — same geometry the /p/ stage renders, as data-URI
 *  (satori can't run the lucide React components). */
const lucide = (body: string, stroke = ZINC) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
  )}`;

const STAR_PATH =
  '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 1 1.597-1.16z"/>';
const STAR_URI = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="28" height="28" fill="#fbbf24">${STAR_PATH}</svg>`
)}`;

const HAND_PATHS =
  '<path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8"/><path d="m7 15-1.76-1.76a2 2 0 0 0-2.83 2.82l3.6 3.6C7.5 21.14 9.2 22 12 22h2a8 8 0 0 0 8-8V7a2 2 0 0 0-2-2a2 2 0 0 0-2 2v4"/>';

const MEDAL_ICONS = [
  lucide('<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.735H5.81a1 1 0 0 1-.957-.735L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>', "#fde68a"),
  lucide('<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>'),
  lucide('<path d="M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15"/><circle cx="12" cy="17" r="5"/><path d="M12 18v-2h-.5"/>'),
];

const ICONS = {
  pumps: lucide('<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>'),
  chokes: lucide(HAND_PATHS),
  views: lucide('<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>'),
  links: lucide('<path d="M9 17H7A5 5 0 0 1 7 7h2"/><path d="M15 7h2a5 5 0 1 1 0 10h-2"/><line x1="8" x2="16" y1="12" y2="12"/>'),
  pumpOpens: lucide('<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>'),
  engagements: lucide('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'),
};

/** RankBadge pill, dark variants — same gradients/borders as the component. */
function badgeStyle(rank: number) {
  const styles = [
    {
      border: "rgba(251,191,36,0.7)",
      background:
        "linear-gradient(135deg, rgba(251,191,36,0.55) 0%, rgba(217,119,6,0.30) 50%, rgba(252,211,77,0.45) 100%)",
      color: "#fde68a",
      glow: "0 0 26px rgba(251,191,36,0.55)",
    },
    {
      border: "rgba(203,213,225,0.6)",
      background:
        "linear-gradient(135deg, rgba(226,232,240,0.45) 0%, rgba(100,116,139,0.22) 50%, rgba(241,245,249,0.38) 100%)",
      color: "#e2e8f0",
      glow: "0 0 22px rgba(203,213,225,0.40)",
    },
    {
      border: "rgba(251,146,60,0.6)",
      background:
        "linear-gradient(135deg, rgba(249,115,22,0.48) 0%, rgba(146,64,14,0.24) 50%, rgba(251,146,60,0.40) 100%)",
      color: "#fdba74",
      glow: "0 0 22px rgba(234,124,58,0.40)",
    },
  ];
  return styles[rank - 1] ?? null;
}

function RankPill({ rank, house }: { rank: number; house?: boolean }) {
  const podium = rank >= 1 && rank <= 3;
  const s = podium ? badgeStyle(rank) : null;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        alignSelf: "flex-start",
        borderRadius: 999,
        border: `2px solid ${s ? s.border : "rgba(255,255,255,0.14)"}`,
        background: s ? s.background : "transparent",
        color: s ? s.color : "#e4e4e7",
        boxShadow: s ? s.glow : "none",
        padding: "10px 26px",
        fontSize: 26,
        fontWeight: 900,
        letterSpacing: "0.14em",
      }}
    >
      {podium && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={MEDAL_ICONS[rank - 1]} width={30} height={30} alt="" />
      )}
      <span style={{ display: "flex" }}>#{rank}</span>
      {podium && (
        <span
          style={{
            display: "flex",
            fontStyle: "italic",
            fontWeight: 700,
            textTransform: "none",
            letterSpacing: 0,
            opacity: 0.9,
          }}
        >
          · {COURT_TITLES[rank - 1]}
        </span>
      )}
      {house && <span style={{ display: "flex", color: HOT }}>· THE HOUSE</span>}
    </div>
  );
}

function GlassTile({
  logoDataUri,
  microlabel,
}: {
  logoDataUri: string | null;
  microlabel?: string;
}) {
  return (
    <div
      style={{
        position: "relative",
        width: 104,
        height: 104,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 4,
        overflow: "hidden",
        borderRadius: 29,
        border: "1px solid rgba(255,255,255,0.16)",
        background:
          "linear-gradient(180deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.05) 100%)",
      }}
    >
      {logoDataUri ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoDataUri}
          width={78}
          height={78}
          style={{ objectFit: "contain" }}
        />
      ) : microlabel ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={HAND_URI} width={44} height={44} />
          <span style={{ display: "flex", fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.55)" }}>
            {microlabel}
          </span>
        </>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={HAND_URI} width={56} height={56} />
      )}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: "50%",
          display: "flex",
          background:
            "linear-gradient(180deg, rgba(255,255,255,0.30) 0%, rgba(255,255,255,0) 100%)",
          borderRadius: "29px 29px 0 0",
        }}
      />
    </div>
  );
}

function StatTile({
  icon,
  value,
  label,
}: {
  icon: string;
  value: string;
  label: string;
}) {
  return (
    <div
      style={{
        flex: 1,
        height: 112,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        borderRadius: 22,
        border: "1px solid rgba(255,255,255,0.10)",
        background: "rgba(255,255,255,0.03)",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={icon} width={26} height={26} />
      <div style={{ display: "flex", fontSize: 32, fontWeight: 900, color: "#fafafa" }}>
        {value}
      </div>
      <div style={{ display: "flex", fontSize: 16, fontWeight: 900, letterSpacing: "0.18em", color: ZINC }}>
        {label}
      </div>
    </div>
  );
}

export interface ProjectOgProps {
  project: Project | null;
  totals: Totals | undefined;
  rank: number;
  onBoard: boolean;
  logoDataUri: string | null;
  rating?: { n: number; avg: number } | null;
}

/** The /p/ stage card, cloned 1:1 for share crawlers. */
export function ProjectOg({ project, totals, rank, onBoard, logoDataUri, rating }: ProjectOgProps) {
  const votes = totals?.votes ?? 0;
  const chokes = totals?.clicks ?? 0;
  const views = totals?.views ?? 0;
  const links = totals?.linkClicks ?? 0;
  const pumps = totals?.pumpOpens ?? 0;
  const usd = (totals?.usdCents ?? 0) / 100;
  const score = chokes * 3 + views + links + pumps;

  const tiles = [
    { icon: ICONS.pumps, value: votes, label: "PUMPS" },
    { icon: ICONS.chokes, value: chokes, label: "CHOKES" },
    { icon: ICONS.views, value: views, label: "VIEWS" },
    { icon: ICONS.links, value: links, label: "LINKS" },
    { icon: ICONS.pumpOpens, value: pumps, label: "PUMPS" },
    { icon: ICONS.engagements, value: score, label: "ENGAGEMENTS" },
  ];

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: INK,
        backgroundImage:
          "radial-gradient(640px 420px at 8% 108%, rgba(204,255,0,0.10), transparent 60%)",
        fontFamily: OG_FAMILY,
      }}
    >
      <div
        style={{
          width: 1060,
          height: 566,
          display: "flex",
          flexDirection: "column",
          borderRadius: 36,
          border: "2px solid rgba(255,255,255,0.10)",
          background: "linear-gradient(180deg, #121217 0%, #0b0b10 100%)",
          padding: "34px 38px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 26 }}>
          <GlassTile
            logoDataUri={logoDataUri}
            microlabel={project?.house ? "outchoke" : undefined}
          />
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <RankPill rank={rank} house={project?.house} />
            <div
              style={{
                display: "flex",
                fontSize: 46,
                fontWeight: 900,
                letterSpacing: "-0.045em",
                color: "#fafafa",
                textTransform: "uppercase",
              }}
            >
              {project?.name ?? "NOT ON THE BOARD"}
            </div>
            <div style={{ display: "flex", fontSize: 23, fontWeight: 700, color: ZINC }}>
              {(project?.domain ?? "").toLowerCase()}
            </div>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 20,
            marginTop: 24,
            flexShrink: 0,
            height: 78,
          }}
        >
          <span
            style={{
              display: "flex",
              fontSize: 64,
              fontWeight: 900,
              color: LIME,
              letterSpacing: "-0.03em",
              lineHeight: 1,
              textShadow: "0 0 30px rgba(204,255,0,0.45)",
            }}
          >
            {usd.toLocaleString("en-US")}
          </span>
          <span style={{ display: "flex", fontSize: 23, fontWeight: 900, letterSpacing: "0.12em", color: ZINC, lineHeight: 1 }}>
            PUMPED · SCORE {score.toLocaleString("en-US")}
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: "auto", paddingBottom: 2 }}>
          <div style={{ display: "flex", gap: 12 }}>
            {tiles.slice(0, 3).map((t) => (
              <StatTile key={t.label + String(t.value)} {...t} value={t.value.toLocaleString("en-US")} />
            ))}
          </div>
          <div style={{ display: "flex", gap: 12 }}>
            {tiles.slice(3).map((t) => (
              <StatTile key={t.label + String(t.value)} {...t} value={t.value.toLocaleString("en-US")} />
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 8, marginTop: 4 }}>
            {rating ? (
              <span
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  marginRight: "auto",
                  padding: "6px 14px",
                  borderRadius: 999,
                  border: "1px solid rgba(251,191,36,0.45)",
                  background: "rgba(251,191,36,0.10)",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={STAR_URI} width={18} height={18} alt="" />
                <span style={{ display: "flex", fontSize: 15, fontWeight: 900, color: "#fbbf24" }}>
                  {rating.avg.toFixed(1)}
                </span>
                <span style={{ display: "flex", fontSize: 12, fontWeight: 700, color: ZINC }}>
                  / 5 · {rating.n.toLocaleString("en-US")} real-receipt ratings
                </span>
              </span>
            ) : null}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={HAND_URI} width={20} height={20} />
            <span style={{ fontSize: 14, fontWeight: 900, color: "#fafafa", letterSpacing: "-0.02em" }}>
              OUTCHOKE<span style={{ color: LIME }}>.LOL</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
