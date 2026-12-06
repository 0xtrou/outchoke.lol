import { ImageResponse } from "next/og";
import { getOgFonts } from "@/lib/og-font";
import { DonorOg, DONOR_OG_SIZE } from "@/components/og/DonorOg";
import { store } from "@/lib/store";
import { toPower } from "@/lib/power";

// node runtime: revalidate is ignored on edge → image frozen at build time
// D1 is only reachable per request (never at build): render on demand.
export const dynamic = "force-dynamic";
export const alt = "pumper page on OUTCHOKE.LOL";
export const size = DONOR_OG_SIZE;

export default async function DonorOgImage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const page = await store.donorPage(key).catch(() => null);
  const d = page?.donor;

  // one resolved label — latest opted-in handle or the stable anon# tag;
  // the old "name (truncated@email)" paren-splitting hack is obsolete
  const name = d?.who || key.slice(0, 12);
  const backed = new Set((page?.donations ?? []).map((x) => x.projectId)).size;

  return new ImageResponse(
    (
      <DonorOg
        name={name}
        totalPower={toPower(d?.totalCents ?? 0)}
        votes={d?.votes ?? 0}
        projectsBacked={backed}
        lastTier={d?.lastTier}
      />
    ),
    { ...size, fonts: await getOgFonts() }
  );
}
