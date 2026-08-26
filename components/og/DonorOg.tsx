import { HAND_URI } from "@/lib/brand-image";
import { OG_FAMILY } from "@/lib/og-font";

const ZINC = "#a1a1aa";
const LIME = "#ccff00";
const GOLD = "#f5c518";

function Tile({ icon, value, label }: { icon: string; value: string; label: string }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        flex: 1,
        height: 112,
        background: "linear-gradient(180deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.02) 100%)",
        border: "1px solid rgba(255,255,255,0.10)",
        borderRadius: 18,
      }}
    >
      <div style={{ display: "flex", fontSize: 24, marginBottom: 8 }}>{icon}</div>
      <div style={{ display: "flex", fontSize: 42, fontWeight: 900 }}>{value}</div>
      <div style={{ display: "flex", fontSize: 15, fontWeight: 800, letterSpacing: "0.14em", color: ZINC, marginTop: 6 }}>
        {label}
      </div>
    </div>
  );
}

export const DONOR_OG_SIZE = { width: 1200, height: 630 };

export interface DonorOgProps {
  name: string;
  rank?: number;
  totalUsd: number;
  votes: number;
  projectsBacked: number;
  lastTier?: string;
}

export function DonorOg({ name, rank, totalUsd, votes, projectsBacked, lastTier }: DonorOgProps) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        padding: "44px 60px 36px",
        background:
          "radial-gradient(720px 420px at -5% -12%, rgba(204,255,0,0.14), transparent 60%), radial-gradient(900px 520px at 110% 118%, rgba(64,120,255,0.12), transparent 55%), linear-gradient(135deg, #07070b 45%, #101807 100%)",
        color: "#fafafa",
        fontFamily: OG_FAMILY,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={HAND_URI} width={30} height={30} />
          <span style={{ display: "flex", fontSize: 26, fontWeight: 900, letterSpacing: "0.04em" }}>
            OUTCHOKE<span style={{ display: "flex", color: LIME }}>.LOL</span>
          </span>
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 22,
            fontWeight: 900,
            letterSpacing: "0.16em",
            color: GOLD,
            border: `2px solid ${GOLD}`,
            borderRadius: 999,
            padding: "8px 22px",
          }}
        >
          {rank ? `PUMPER RANK #${rank}` : "PUMPER"}
        </div>
      </div>

      <div style={{ display: "flex", fontSize: 30, fontWeight: 800, color: ZINC, marginTop: 40 }}>
        🫱 the hands behind the wave
      </div>
      <div style={{ display: "flex", fontSize: 84, fontWeight: 900, letterSpacing: "-0.04em", margin: "8px 0 4px" }}>
        {name}
      </div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 16, marginBottom: 26 }}>
        <span style={{ display: "flex", fontSize: 58, fontWeight: 900, color: LIME, letterSpacing: "-0.03em" }}>
          ${totalUsd.toLocaleString("en-US")}
        </span>
        <span style={{ display: "flex", fontSize: 26, fontWeight: 800, color: "#d4d4d8" }}>pumped</span>
      </div>

      <div style={{ display: "flex", gap: 14, width: "100%" }}>
        <Tile icon="🚀" value={votes.toLocaleString("en-US")} label="PUMPS" />
        <Tile icon="🧩" value={projectsBacked.toLocaleString("en-US")} label="PRODUCTS PUMPED" />
        <Tile icon="👑" value={(lastTier || "—").toUpperCase()} label="LAST TIER" />
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 22, fontWeight: 700, color: ZINC, marginTop: "auto" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={HAND_URI} width={24} height={24} />
        <span style={{ display: "flex" }}>
          outchoke.lol — every product, one leaderboard · emails always truncated
        </span>
      </div>
    </div>
  );
}

