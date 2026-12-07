import { readFile } from "node:fs/promises";
import { join } from "node:path";

type OgFont = {
  name: string;
  data: ArrayBuffer;
  weight: 400 | 700 | 900;
  style: "normal";
};

/** Embedded Inter (closest free match to the app's system-ui stack) so every
 *  ImageResponse renders identical type instead of satori's fallback font.
 *  The fonts live in public/og-fonts and are read from disk (the Vercel
 *  function bundle includes them: see outputFileTracingIncludes in next.config.ts). */
export const OG_FAMILY = "Inter";

let fontsPromise: Promise<OgFont[]> | null = null;

async function load(): Promise<OgFont[]> {
  const files = [
    ["Inter-Regular.otf", 400],
    ["Inter-Bold.otf", 700],
    ["Inter-Black.otf", 900],
  ] as const;
  return Promise.all(
    files.map(async ([file, weight]) => {
      const buf = await readFile(join(process.cwd(), "public/og-fonts", file));
      const data = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
      return { name: OG_FAMILY, data, weight, style: "normal" as const };
    })
  );
}

export function getOgFonts(): Promise<OgFont[]> {
  fontsPromise ??= load().catch((e) => {
    fontsPromise = null;
    throw e;
  });
  return fontsPromise;
}
