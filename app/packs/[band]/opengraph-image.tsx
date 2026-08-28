import { ImageResponse } from "next/og";
import { BANDS, bandByKey, STORAGE_PER_POWER, fmtInt, type BandKey } from "@/lib/power";
import { OG_FAMILY, getOgFonts } from "@/lib/og-font";
import { OG_SIZE } from "@/components/og/ProjectOg";
import { HAND_URI } from "@/lib/brand-image";

export const revalidate = 3600;
export const size = OG_SIZE;
export const alt = "OUTCHOKE.LOL credit pack";

const ZINC = "#a1a1aa";
const INK = "#060608";
const FG = "#ededed";
const LIME = "#ccff00";

/** GiftBar pack-chip icon geometry (lucide), as data-URI — satori can't run
 *  lucide React components. Same set IconGlyph maps: Sparkles/Zap/Gem/Rocket/
 *  Crown/Landmark. */
const lucide = (body: string, stroke = FG) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
  )}`;

const BAND_ICON: Record<BandKey, string> = {
  spice: lucide(
    '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/><path d="M4 17v2"/><path d="M5 18H3"/>'
  ),
  fire: lucide('<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>'),
  ice: lucide(
    '<path d="M6 3h12l4 6-10 13L2 9Z"/><path d="M11 3 8 9l4 13 4-13-3-6"/><path d="M2 9h20"/>'
  ),
  moon: lucide(
    '<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>'
  ),
  king: lucide(
    '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.735H5.81a1 1 0 0 1-.957-.735L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>'
  ),
  whale: lucide(
    '<line x1="3" x2="21" y1="22" y2="22"/><line x1="6" x2="6" y1="18" y2="11"/><line x1="10" x2="10" y1="18" y2="11"/><line x1="14" x2="14" y1="18" y2="11"/><line x1="18" x2="18" y1="18" y2="11"/><polygon points="12 2 20 7 4 7"/>'
  ),
};

export default async function PackImage({ params }: { params: Promise<{ band: string }> }) {
  const { band: key } = await params;
  const band = bandByKey(key);
  const icon = BAND_ICON[(band?.key ?? "spice") as BandKey];
  const label = band
    ? `power · $${fmtInt(band.power / STORAGE_PER_POWER)}`
    : "credit pack";
  const power = band ? fmtInt(band.power) : "—";
  const fonts = await getOgFonts();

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
          gap: 48,
          background: INK,
          fontFamily: OG_FAMILY,
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 24,
            width: 640,
            padding: "64px 48px 48px",
            borderRadius: 64,
            border: "4px solid rgba(255,255,255,0.1)",
            background: "rgba(255,255,255,0.04)",
          }}
        >
          {/* GiftBar chip: size-6 glyph → 96px at ×4 */}
          <img src={icon} width={96} height={96} alt="" />
          {/* text-base font-black tabular-nums leading-none → 64px/900 */}
          <div style={{ display: "flex", fontSize: 64, fontWeight: 900, lineHeight: 1, color: FG }}>
            {power}
          </div>
          {/* text-[9px] font-black uppercase tracking-widest → 36px/900 */}
          <div
            style={{
              display: "flex",
              fontSize: 36,
              fontWeight: 900,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: ZINC,
            }}
          >
            {label}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={HAND_URI} width={34} height={34} alt="" />
          <div
            style={{
              display: "flex",
              fontSize: 30,
              fontWeight: 900,
              letterSpacing: "0.28em",
              textTransform: "uppercase",
              color: LIME,
            }}
          >
            OUTCHOKE.LOL
          </div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts }
  );
}
