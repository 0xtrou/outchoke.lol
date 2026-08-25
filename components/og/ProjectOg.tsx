import type { Project, Totals } from "@/lib/types";

export const OG_SIZE = { width: 1200, height: 630 };

const ZINC = "#a1a1aa";
const LIME = "#ccff00";
const GOLD = "#f5c518";

function medal(rank: number): { color: string; label: string } {
  if (rank === 1) return { color: GOLD, label: "RANK #1 · THE FINAL BOSS" };
  if (rank === 2) return { color: "#c0c0c0", label: "RANK #2" };
  if (rank === 3) return { color: "#cd7f32", label: "RANK #3" };
  return { color: LIME, label: `RANK #${rank}` };
}

function Tile({ icon, value, label }: { icon: string; value: string; label: string }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        flex: 1,
        height: 118,
        background:
          "linear-gradient(180deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.02) 100%)",
        border: "1px solid rgba(255,255,255,0.10)",
        borderRadius: 18,
      }}
    >
      <div style={{ display: "flex", fontSize: 24, marginBottom: 8 }}>{icon}</div>
      <div style={{ display: "flex", fontSize: 44, fontWeight: 900, letterSpacing: "-0.01em" }}>
        {value}
      </div>
      <div style={{ display: "flex", fontSize: 15, fontWeight: 800, letterSpacing: "0.14em", color: ZINC, marginTop: 6 }}>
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
}

/** Premium share-card shell shared by /p/[id] and /details OG routes. */
export function ProjectOg({ project, totals, rank, onBoard }: ProjectOgProps) {
  const votes = totals?.votes ?? 0;
  const chokes = totals?.clicks ?? 0;
  const views = totals?.views ?? 0;
  const links = totals?.linkClicks ?? 0;
  const pumps = totals?.pumpOpens ?? 0;
  const searches = totals?.searches ?? 0;
  const usd = (totals?.usdCents ?? 0) / 100;
  const score = chokes * 3 + views + links + pumps;
  const m = medal(rank);

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        padding: "44px 60px 36px",
        background:
          "radial-gradient(720px 420px at 8% -10%, rgba(204,255,0,0.13), transparent 60%), radial-gradient(900px 520px at 108% 115%, rgba(64,120,255,0.12), transparent 55%), linear-gradient(135deg, #07070b 45%, #101807 100%)",
        color: "#fafafa",
        fontFamily: "sans-serif",
        position: "relative",
      }}
    >
      {/* top bar */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
        <div style={{ display: "flex", fontSize: 26, fontWeight: 900, letterSpacing: "0.04em" }}>
          🫳 OUTCHOKE<span style={{ display: "flex", color: LIME }}>.LOL</span>
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 22,
            fontWeight: 900,
            letterSpacing: "0.16em",
            color: m.color,
            border: `2px solid ${m.color}`,
            borderRadius: 999,
            padding: "8px 22px",
          }}
        >
          {onBoard ? m.label : "NOT ON THE BOARD"}
        </div>
      </div>

      {/* identity block */}
      <div style={{ display: "flex", alignItems: "center", gap: 28, marginTop: 34 }}>
        <span style={{ display: "flex", fontSize: 104, lineHeight: 1 }}>{project?.emoji ?? "📦"}</span>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ display: "flex", fontSize: 86, fontWeight: 900, letterSpacing: "-0.045em", lineHeight: 1 }}>
            {(project?.name ?? "").toUpperCase()}
          </span>
          <span style={{ display: "flex", fontSize: 26, fontWeight: 700, color: ZINC }}>
            {(project?.domain ?? "").toLowerCase()}
          </span>
        </div>
      </div>

      {/* money line */}
      <div style={{ display: "flex", alignItems: "baseline", gap: 18, margin: "22px 0 24px" }}>
        <span style={{ display: "flex", fontSize: 58, fontWeight: 900, color: LIME, letterSpacing: "-0.03em" }}>
          ${usd.toLocaleString("en-US")}
        </span>
        <span style={{ display: "flex", fontSize: 26, fontWeight: 800, color: "#d4d4d8" }}>pumped</span>
        <span style={{ display: "flex", fontSize: 26, fontWeight: 800, color: ZINC }}>
          · engagement score {score.toLocaleString("en-US")}
        </span>
      </div>

      {/* metric strip */}
      <div style={{ display: "flex", gap: 14, width: "100%" }}>
        <Tile icon="🚀" value={votes.toLocaleString("en-US")} label="PUMPS" />
        <Tile icon="🫳" value={chokes.toLocaleString("en-US")} label="CHOKES" />
        <Tile icon="👁️" value={views.toLocaleString("en-US")} label="VIEWS" />
        <Tile icon="🔍" value={(searches ?? 0).toLocaleString("en-US")} label="SEARCHES" />
        <Tile icon="🔗" value={links.toLocaleString("en-US")} label="LINKS" />
        <Tile icon="🫱" value={score.toLocaleString("en-US")} label="SCORE" />
      </div>

      {/* footer */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", marginTop: "auto" }}>
        <span style={{ display: "flex", fontSize: 22, fontWeight: 700, color: ZINC }}>
          🫳 outchoke.lol — every product, one leaderboard
        </span>
        <span style={{ display: "flex", fontSize: 22, fontWeight: 800, color: "#d4d4d8" }}>
          money talks, the rest walks
        </span>
      </div>
    </div>
  );
}
