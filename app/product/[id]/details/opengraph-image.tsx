import { ImageResponse } from "next/og";
import { store } from "@/lib/store";
import { SEED } from "@/lib/seed";

// node runtime: revalidate is ignored on edge → image frozen at build time
export const revalidate = 60;
export const alt = "rank + live stats on OUTCHOKE.LOL";
export const size = { width: 1200, height: 630 };

const ZINC = "#a1a1aa";
const LIME = "#ccff00";

function Tile({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        flex: 1,
        background: "rgba(255,255,255,0.04)",
        border: "1px solid rgba(255,255,255,0.09)",
        borderRadius: 16,
        padding: "18px 8px",
      }}
    >
      <div style={{ display: "flex", fontSize: 26, marginBottom: 6 }}>{icon}</div>
      <div style={{ display: "flex", fontSize: 42, fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>
        {value}
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 17,
          fontWeight: 800,
          letterSpacing: "0.12em",
          color: ZINC,
          marginTop: 4,
        }}
      >
        {label}
      </div>
    </div>
  );
}

export default async function ProjectOgImage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let p = SEED.find((s) => s.project.id === id)?.project;
  let t = SEED.find((s) => s.project.id === id)?.totals;
  let rank = 0;
  try {
    await store.ensureInit();
    const all = await store.listProjects();
    const found = all.find((x) => x.id === id);
    if (found) {
      p = found;
      t = {
        usdCents: found.usdCents,
        votes: found.votes,
        clicks: found.clicks,
        views: found.views,
        linkClicks: found.linkClicks,
        pumpOpens: found.pumpOpens,
      };
      rank = found.rank;
    }
  } catch {
    /* fallback keeps seed meta */
  }

  const votes = t?.votes ?? 0;
  const chokes = t?.clicks ?? 0;
  const views = t?.views ?? 0;
  const links = t?.linkClicks ?? 0;
  const pumps = t?.pumpOpens ?? 0;
  const usd = (t?.usdCents ?? 0) / 100;
  const score = chokes * 3 + views + links + pumps;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #07070b 60%, #12210a 100%)",
          color: "#f4f4f5",
          fontFamily: "sans-serif",
          padding: "40px 56px",
        }}
      >
        <div style={{ display: "flex", fontSize: 34, fontWeight: 800, color: ZINC, letterSpacing: "0.06em" }}>
          {p ? `RANK #${rank || "?"}` : "NOT ON THE BOARD"}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 24, margin: "10px 0 2px" }}>
          <span style={{ display: "flex", fontSize: 96 }}>{p?.emoji ?? "📦"}</span>
          <span style={{ display: "flex", fontSize: 84, fontWeight: 900, letterSpacing: "-0.04em" }}>
            {(p?.name ?? id).toUpperCase()}
          </span>
        </div>
        <div style={{ display: "flex", fontSize: 52, fontWeight: 900, color: LIME, marginBottom: 26 }}>
          {"$"}
          {usd.toLocaleString("en-US")} voted
        </div>

        <div style={{ display: "flex", width: "100%", gap: 14 }}>
          <Tile icon="🗳️" label="VOTES" value={votes.toLocaleString("en-US")} />
          <Tile icon="🫳" label="CHOKES" value={chokes.toLocaleString("en-US")} />
          <Tile icon="👁️" label="VIEWS" value={views.toLocaleString("en-US")} />
          <Tile icon="🔗" label="LINKS" value={links.toLocaleString("en-US")} />
          <Tile icon="⚡" label="PUMPS" value={pumps.toLocaleString("en-US")} />
          <Tile icon="🫱" label="SCORE" value={score.toLocaleString("en-US")} />
        </div>

        <div style={{ display: "flex", fontSize: 24, color: ZINC, fontWeight: 700, marginTop: 26 }}>
          🫳 outchoke.lol — the internet's leaderboard
        </div>
      </div>
    ),
    size
  );
}
