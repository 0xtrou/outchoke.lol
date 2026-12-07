import { fmtInt, toPower } from "@/lib/power";
import { ImageResponse } from "next/og";
import { getOgFonts } from "@/lib/og-font";
import { store } from "@/lib/store";
import { SEED } from "@/lib/seed";
import { HAND_URI } from "@/lib/brand-image";

// node runtime: revalidate is ignored on edge → image frozen at build time
// D1 is only reachable per request (never at build): render on demand.
export const dynamic = "force-dynamic";
export const alt = "THE RANKS — every product, one leaderboard";
export const size = { width: 1200, height: 630 };

export default async function RanksOgImage() {
  let projects = SEED.map((s, i) => ({ ...s.project, ...s.totals, rank: i + 1 }));
  try {
    const live = await store.listProjects();
    // empty board is REAL data post-purge — only a thrown fetch may fall back to SEED
    projects = live;
  } catch {
    /* demo fallback */
  }
  const top = projects.slice(0, 5);
  const medals = ["#1", "#2", "#3", "#4", "#5"];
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
          background: "linear-gradient(160deg, #07070b 55%, #12210a 100%)",
          color: "#f4f4f5",
          fontFamily: "sans-serif",
          position: "relative",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 38, fontWeight: 900, letterSpacing: "-0.04em" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={HAND_URI} width={40} height={40} />
          <span style={{ display: "flex" }}>
            THE RANKS <span style={{ color: "#ccff00" }}>.LOL</span>
          </span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 28, alignItems: "center" }}>
          {top.map((p, i) => (
            <div
              key={p.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                marginTop: i === 0 ? 0 : 14,
                fontSize: i === 0 ? 46 : 32,
                fontWeight: 900,
              }}
            >
              <span style={{ display: "flex", width: 60 }}>{medals[i]}</span>
              <span style={{ display: "flex", letterSpacing: "-0.03em" }}>{p.name.toUpperCase()}</span>
              <span style={{ display: "flex", color: "#ccff00" }}>
                {fmtInt(toPower(p.usdCents))}
              </span>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", marginTop: 30, fontSize: 22, color: "#a1a1aa", fontWeight: 700 }}>
          ranked by pump totals · choke with honor, outlast the rest
        </div>
        <div
          style={{
            position: "absolute",
            bottom: 28,
            right: 36,
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={HAND_URI} width={20} height={20} />
          <span style={{ display: "flex", fontSize: 14, fontWeight: 900, color: "#fafafa", letterSpacing: "-0.02em" }}>
            OPENSOURCE.SOLO.ENGINEER<span style={{ display: "flex", color: "#ccff00" }}>/OUTCHOKE</span>
          </span>
        </div>
      </div>
    ),
    { ...size, fonts: await getOgFonts() }
  );
}
