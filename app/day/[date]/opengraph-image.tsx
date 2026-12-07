import { ImageResponse } from "next/og";
import { getOgFonts } from "@/lib/og-font";
import { store } from "@/lib/store";
import { HAND_URI } from "@/lib/brand-image";
import { fmtInt, toPower } from "@/lib/power";

// node runtime: revalidate is ignored on edge → image frozen at build time
// D1 is only reachable per request (never at build): render on demand.
export const dynamic = "force-dynamic";
export const alt = "the day on OUTCHOKE.LOL";
export const size = { width: 1200, height: 630 };

function fmt(s: string): string {
  // 2026-08-27 → 2026·08·27 for display
  return s.replaceAll("-", "·");
}

export default async function DayOgImage({
  params,
}: {
  params: Promise<{ date: string }>;
}) {
  const { date } = await params;
  let power = "0";
  let pumps = 0;
  let chokes = 0;
  try {
    const d = await store.dayDigest(date);
    if (d) {
      pumps = d.totals.pumps;
      chokes = d.totals.chokes;
      power = fmtInt(toPower(d.totals.usd));
    }
  } catch {
    /* og routes must never 500 */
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
          position: "relative",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 34, fontWeight: 800, letterSpacing: "-0.02em" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={HAND_URI} width={36} height={36} />
          <span style={{ display: "flex" }}>
            THE DAY <span style={{ color: "#ccff00" }}>.LOL</span>
          </span>
        </div>
        <div style={{ display: "flex", fontSize: 76, fontWeight: 900, color: "#ccff00", marginTop: 20 }}>
          {fmt(date)}
        </div>
        <div style={{ display: "flex", fontSize: 26, fontWeight: 800, marginTop: 18 }}>{power} power pumped</div>
        <div style={{ display: "flex", fontSize: 20, fontWeight: 700, color: "#a1a1aa", marginTop: 12 }}>
          {pumps.toLocaleString("en-US")} pumps · {chokes.toLocaleString("en-US")} chokes · every number a receipt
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
