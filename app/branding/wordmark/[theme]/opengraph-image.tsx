import { ImageResponse } from "next/og";
import { notFound } from "next/navigation";
import { HAND_URI, BRAND_LIME } from "@/lib/brand-image";
import { OG_FAMILY, getOgFonts } from "@/lib/og-font";
import { OG_SIZE } from "@/components/og/ProjectOg";

export const revalidate = 3600;
export const size = OG_SIZE;

const INK = "#060608";
const FG = "#ededed";
const PAPER = "#ffffff";
const LIME_DEEP = "#65a30d";

/** Full logo lockup — the BrandLogo component (Hand + OUTCHOKE.LOL) as a
 *  rendered PNG, in dark (brand default) and light. */
export default async function WordmarkImage({
  params,
}: {
  params: Promise<{ theme: string }>;
}) {
  const { theme } = await params;
  if (theme !== "dark" && theme !== "light") notFound();
  const light = theme === "light";
  const fg = light ? PAPER === "#ffffff" ? "#09090b" : PAPER : FG;
  const lime = light ? LIME_DEEP : BRAND_LIME;
  const bg = light ? PAPER : INK;
  const fonts = await getOgFonts();

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 40,
          background: bg,
          fontFamily: OG_FAMILY,
        }}
      >
        <img src={HAND_URI} width={150} height={150} alt="" />
        <div
          style={{
            display: "flex",
            fontSize: 110,
            fontWeight: 900,
            letterSpacing: "-0.05em",
            color: fg,
          }}
        >
          OUTCHOKE
          <span style={{ color: lime }}>.LOL</span>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts }
  );
}
