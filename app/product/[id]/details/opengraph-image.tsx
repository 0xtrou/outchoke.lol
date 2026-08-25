import { ImageResponse } from "next/og";
import { store } from "@/lib/store";
import { SEED } from "@/lib/seed";

// node runtime: revalidate is ignored on edge → image frozen at build time
export const revalidate = 60;
export const alt = "rank on OUTCHOKE.LOL";
export const size = { width: 1200, height: 630 };

export default async function ProjectOgImage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let p = SEED.find((s) => s.project.id === id)?.project;
  let rank = 0;
  let usdCents = 0;
  try {
    await store.ensureInit();
    const all = await store.listProjects();
    const found = all.find((x) => x.id === id);
    if (found) {
      p = found;
      rank = found.rank;
      usdCents = found.usdCents;
    }
  } catch {
    /* demo fallback keeps seed meta */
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
        <div style={{ display: "flex", fontSize: 60, fontWeight: 800, letterSpacing: "-0.02em" }}>
          {p ? `#${rank || "?"}` : "NOT ON THE BOARD"}
        </div>
        <div style={{ display: "flex", fontSize: 160, margin: "12px 0" }}>{p?.emoji ?? "📦"}</div>
        <div style={{ display: "flex", fontSize: 84, fontWeight: 900, letterSpacing: "-0.05em" }}>
          {(p?.name ?? id).toUpperCase()}
        </div>
        <div style={{ display: "flex", fontSize: 44, fontWeight: 900, color: "#ccff00", marginTop: 10 }}>
          {"$"}{(usdCents / 100).toLocaleString("en-US")} voted
        </div>
        <div style={{ display: "flex", fontSize: 24, color: "#a1a1aa", fontWeight: 700, marginTop: 18 }}>
          🫳 outchoke.lol — the .lol leaderboard
        </div>
      </div>
    ),
    size
  );
}
