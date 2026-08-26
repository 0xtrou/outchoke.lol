import { readFile } from "node:fs/promises";
import path from "node:path";

/** Embedded Inter (closest free match to the app's system-ui stack) so every
 *  ImageResponse renders identical type instead of satori's fallback font. */
export const OG_FAMILY = "Inter";

let fontsPromise: Promise<
  { name: string; data: Buffer; weight: number; style: "normal" }[]
> | null = null;

function load(): Promise<
  { name: string; data: Buffer; weight: number; style: "normal" }[]
> {
  const dir = path.join(process.cwd(), "assets", "fonts");
  return Promise.all(
    [
      ["Inter-Regular.otf", 400],
      ["Inter-Bold.otf", 700],
      ["Inter-Black.otf", 900],
    ].map(async ([file, weight]) => ({
      name: OG_FAMILY,
      data: await readFile(path.join(dir, file)),
      weight,
      style: "normal" as const,
    }))
  );
}

export function getOgFonts() {
  fontsPromise ??= load();
  return fontsPromise;
}
