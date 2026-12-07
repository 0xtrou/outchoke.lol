import { HAND_URI } from "@/lib/brand-image";
import { OG_FAMILY } from "@/lib/og-font";

const ZINC = "#a1a1aa";
const LIME = "#ccff00";
const GOLD = "#f5c518";
const INK = "#060608";

/** lucide icon vectors as data-URI — satori can't run the React components
 *  (same geometry/technique as ProjectOg). */
const lucide = (body: string, stroke = ZINC) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
  )}`;

const ICONS = {
  pumps: lucide('<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>'),
  products: lucide('<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>'),
  tier: lucide('<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>'),
};

function clamp(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function StatTile({ icon, value, label }: { icon: string; value: string; label: string }) {
  return (
    <div
      style={{
        flex: 1,
        height: 108,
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
      <div style={{ display: "flex", fontSize: 34, fontWeight: 900, color: "#fafafa", lineHeight: 1 }}>
        {value}
      </div>
      <div style={{ display: "flex", fontSize: 15, fontWeight: 900, letterSpacing: "0.18em", color: ZINC }}>
        {label}
      </div>
    </div>
  );
}

export const DONOR_OG_SIZE = { width: 1200, height: 630 };

export interface DonorOgProps {
  name: string;
  sub?: string;
  rank?: number;
  totalPower: number;
  votes: number;
  projectsBacked: number;
  lastTier?: string;
}

/** The /u/ pumper card, cloned from the /p/ stage layout for crawlers. */
export function DonorOg({ name, sub, rank, totalPower, votes, projectsBacked, lastTier }: DonorOgProps) {
  const heroSize = name.length > 18 ? 54 : 72;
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
          <div
            style={{
              position: "relative",
              width: 104,
              height: 104,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
              borderRadius: 29,
              border: "1px solid rgba(255,255,255,0.16)",
              background:
                "linear-gradient(180deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.05) 100%)",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={HAND_URI} width={56} height={56} />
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
          <div style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 700 }}>
            <div
              style={{
                display: "flex",
                alignSelf: "flex-start",
                fontSize: 20,
                fontWeight: 900,
                letterSpacing: "0.16em",
                color: rank ? GOLD : "#e4e4e7",
                border: `2px solid ${rank ? GOLD : "rgba(255,255,255,0.14)"}`,
                borderRadius: 999,
                padding: "6px 18px",
              }}
            >
              {rank ? `PUMPER RANK #${rank}` : "PUMPER"}
            </div>
            <div
              style={{
                display: "flex",
                fontSize: heroSize,
                fontWeight: 900,
                letterSpacing: "-0.04em",
                color: "#fafafa",
                lineHeight: 1.05,
              }}
            >
              {clamp(name, 24)}
            </div>
            {sub ? (
              <div style={{ display: "flex", fontSize: 23, fontWeight: 700, color: ZINC }}>
                {clamp(sub, 44)}
              </div>
            ) : null}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 20, marginTop: 28, height: 78 }}>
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
            {totalPower.toLocaleString("en-US")}
          </span>
          <span style={{ display: "flex", fontSize: 23, fontWeight: 900, letterSpacing: "0.12em", color: ZINC, lineHeight: 1 }}>
            POWER PUMPED
          </span>
        </div>

        <div style={{ display: "flex", gap: 12, marginTop: "auto" }}>
          <StatTile icon={ICONS.pumps} value={votes.toLocaleString("en-US")} label="PUMPS" />
          <StatTile icon={ICONS.products} value={projectsBacked.toLocaleString("en-US")} label="PRODUCTS" />
          <StatTile icon={ICONS.tier} value={(lastTier || "—").toUpperCase()} label="TOP SIZE" />
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 8, marginTop: 14 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={HAND_URI} width={20} height={20} />
          <span style={{ display: "flex", fontSize: 14, fontWeight: 900, color: "#fafafa", letterSpacing: "-0.02em" }}>
            OPENSOURCE.SOLO.ENGINEER<span style={{ display: "flex", color: LIME }}>/OUTCHOKE</span>
          </span>
        </div>
      </div>
    </div>
  );
}
