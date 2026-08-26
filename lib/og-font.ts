import { readFile } from "node:fs/promises";
import path from "node:path";

type OgFont = {
  name: string;
  data: Buffer;
  weight: 400 | 700 | 900;
  style: "normal";
};

/** Embedded Inter (closest free match to the app's system-ui stack) so every
 *  ImageResponse renders identical type instead of satori's fallback font. */
export const OG_FAMILY = "Inter";

let fontsPromise: Promise<OgFont[]> | null = null;

function load(): Promise<OgFont[]> {
  const dir = path.join(process.cwd(), "assets", "fonts");
  const files = [
    ["Inter-Regular.otf", 400],
    ["Inter-Bold.otf", 700],
    ["Inter-Black.otf", 900],
  ] as const;
  return Promise.all(
    files.map(async ([file, weight]) => ({
      name: OG_FAMILY,
      data: await readFile(path.join(dir, file)),
      weight,
      style: "normal" as const,
    }))
  );
}

export function getOgFonts(): Promise<OgFont[]> {
  fontsPromise ??= load();
  return fontsPromise;
}
