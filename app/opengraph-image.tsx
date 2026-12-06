import { fmtInt, toPower } from "@/lib/power";
import { ImageResponse } from "next/og";
import { getOgFonts } from "@/lib/og-font";
import { store } from "@/lib/store";
import { SEED } from "@/lib/seed";
import { HAND_URI } from "@/lib/brand-image";

// node runtime: revalidate is ignored on edge → image frozen at build time
// D1 is only reachable per request (never at build): render on demand.
export const dynamic = "force-dynamic";
export const alt = "OUTCHOKE.LOL — the internet's leaderboard";
export const size = { width: 1200, height: 630 };

export default async function OgImage() {
  let totalCents = SEED.reduce((a, s) => a + s.totals.usdCents, 0);
  let count = SEED.length;
  try {
    const projects = await store.listProjects();
    totalCents = projects.reduce((a, p) => a + p.usdCents, 0);
    count = projects.length;
  } catch {
    /* demo fallback */
  }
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
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={HAND_URI} width={120} height={120} />
        <div style={{ display: "flex", fontSize: 96, fontWeight: 900, letterSpacing: "-0.05em" }}>
          OUTCHOKE<span style={{ color: "#ccff00" }}>.LOL</span>
        </div>
        <div style={{ display: "flex", fontSize: 42, fontWeight: 800, color: "#ccff00", marginTop: 12 }}>
          {fmtInt(toPower(totalCents))} TOTAL POWER
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 26,
            fontWeight: 700,
            color: "#a1a1aa",
            marginTop: 10,
          }}
        >
          the internet's leaderboard · {count} on the board · choke with honor
        </div>
      </div>
    ),
    { ...size, fonts: await getOgFonts() }
  );
}
