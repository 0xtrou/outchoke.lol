import { getCloudflareContext } from "@opennextjs/cloudflare";
import { BASE_PATH } from "@/lib/base-path";

type OgFont = {
  name: string;
  data: ArrayBuffer;
  weight: 400 | 700 | 900;
  style: "normal";
};

/** Embedded Inter (closest free match to the app's system-ui stack) so every
 *  ImageResponse renders identical type instead of satori's fallback font.
 *  Workers have no filesystem: the fonts ship as static assets
 *  (public/og-fonts, emitted under the base path: .open-next/assets/outchoke/og-fonts)
 *  and are read through the ASSETS binding. */
export const OG_FAMILY = "Inter";

let fontsPromise: Promise<OgFont[]> | null = null;

async function load(): Promise<OgFont[]> {
  const { env } = await getCloudflareContext({ async: true });
  const files = [
    ["Inter-Regular.otf", 400],
    ["Inter-Bold.otf", 700],
    ["Inter-Black.otf", 900],
  ] as const;
  return Promise.all(
    files.map(async ([file, weight]) => {
      const res = await env.ASSETS.fetch(new URL(`${BASE_PATH}/og-fonts/${file}`, "https://assets.local"));
      if (!res.ok) throw new Error(`og font ${file}: ${res.status}`);
      return { name: OG_FAMILY, data: await res.arrayBuffer(), weight, style: "normal" as const };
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
