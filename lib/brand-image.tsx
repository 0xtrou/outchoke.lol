import { ImageResponse } from "next/og";

/**
 * Brand renderer for PWA icons — mirrors components/BrandLogo.tsx: lucide
 * Hand in lime + OUTCHOKE.LOL wordmark. Satori can't render JSX SVG, so the
 * glyph rides as a data-URI <img> (same path as the old inline favicon).
 */

export const BRAND_LIME = "#ccff00";
export const BRAND_DARK = "#0a0a0f";
export const BRAND_NAME = "OUTCHOKE.LOL";

const HAND_SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${BRAND_LIME}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">` +
  `<path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2"/>` +
  `<path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2"/>` +
  `<path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8"/>` +
  `<path d="m7 15-1.76-1.76a2 2 0 0 0-2.83 2.82l3.6 3.6C7.5 21.14 9.2 22 12 22h2a8 8 0 0 0 8-8V7a2 2 0 0 0-2-2a2 2 0 0 0-2 2v4"/>` +
  `</svg>`;
export const HAND_URI = `data:image/svg+xml,${encodeURIComponent(HAND_SVG)}`;

/** "?resolution=400x400" → { w, h }, clamped to sane icon bounds. */
export function parseResolution(
  raw: string | null,
  fallback = 512
): { w: number; h: number } {
  const m = /^(\d{1,4})x(\d{1,4})$/.exec(raw ?? "");
  if (!m) return { w: fallback, h: fallback };
  const clamp = (n: number) => Math.min(4096, Math.max(16, n));
  return { w: clamp(Number(m[1])), h: clamp(Number(m[2])) };
}

/** logo__icon_only — hand glyph on a dark tile. "any" gets a friendly
 *  rounded-square (Apple ~22.4% radius, transparent corners); "maskable"
 *  must stay full-bleed because the OS applies its own mask. */
export function brandIconImage(size: number, maskable = false): ImageResponse {
  // Maskable icons get cut by arbitrary OS masks — keep the glyph inside
  // the centered ~52% safe zone; "any" can breathe at ~64%.
  const ratio = maskable ? 0.52 : 0.64;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: BRAND_DARK,
          borderRadius: maskable ? 0 : Math.round(size * 0.224),
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={HAND_URI}
          width={Math.round(size * ratio)}
          height={Math.round(size * ratio)}
        />
      </div>
    ),
    { width: size, height: size }
  );
}

/** logo__full — hand + wordmark lockup on dark, any WxH. Ratios mirror
 *  BrandLogo exactly: glyph 24px : font-sm 14px : gap-2 8px. */
export function brandFullImage(w: number, h: number): ImageResponse {
  const glyph = Math.round(h * 0.5);
  const fontSize = Math.round((glyph * 14) / 24);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: Math.round(glyph / 3),
          background: BRAND_DARK,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={HAND_URI} width={glyph} height={glyph} />
        <div
          style={{
            display: "flex",
            fontSize,
            fontWeight: 900,
            letterSpacing: "-0.04em",
            color: "#fafafa",
          }}
        >
          OUTCHOKE
          <span style={{ color: BRAND_LIME }}>.LOL</span>
        </div>
      </div>
    ),
    { width: w, height: h }
  );
}
