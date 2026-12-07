import { fmtInt, toPower } from "@/lib/power";
import { ImageResponse } from "next/og";
import { getOgFonts } from "@/lib/og-font";
import { store } from "@/lib/store";
import { SEED } from "@/lib/seed";
import { HAND_URI } from "@/lib/brand-image";

// node runtime: revalidate is ignored on edge → image frozen at build time
// D1 is only reachable per request (never at build): render on demand.
export const dynamic = "force-dynamic";
export const alt = "OUTCHOKE.LOL stats — the whole wave in numbers";
export const size = { width: 1200, height: 630 };

export default async function StatsOgImage() {
  let projects = SEED.map((s, i) => ({ ...s.project, ...s.totals, rank: i + 1 }));
  try {
    const live = await store.listProjects();
    // empty board is REAL data post-purge — only a thrown fetch may fall back to SEED
    projects = live;
  } catch {
    /* demo fallback */
  }
  const totalCents = projects.reduce((a, p) => a + p.usdCents, 0);
  const totalTaps = projects.reduce((a, p) => a + p.clicks, 0);
  const totalViews = projects.reduce((a, p) => a + (p.views ?? 0), 0);
  const ppc = toPower(totalCents) / Math.max(totalTaps, 1);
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
          position: "relative",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 34, fontWeight: 800, letterSpacing: "-0.02em" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={HAND_URI} width={36} height={36} />
          <span style={{ display: "flex" }}>
            STATS <span style={{ color: "#ccff00" }}>.LOL</span>
          </span>
        </div>
        <div style={{ display: "flex", fontSize: 64, fontWeight: 900, color: "#ccff00", marginTop: 22 }}>
          {fmtInt(toPower(totalCents))}
        </div>
        <div style={{ display: "flex", fontSize: 22, fontWeight: 700, color: "#a1a1aa", marginTop: 14 }}>
          {projects.length} projects · {totalTaps.toLocaleString("en-US")} chokes ·{" "}
          {totalViews.toLocaleString("en-US")} views · {fmtInt(ppc)} power per choke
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
