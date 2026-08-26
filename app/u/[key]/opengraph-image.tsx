import { ImageResponse } from "next/og";
import { getOgFonts } from "@/lib/og-font";
import { DonorOg, DONOR_OG_SIZE } from "@/components/og/DonorOg";
import { store } from "@/lib/store";

// node runtime: revalidate is ignored on edge → image frozen at build time
export const revalidate = 60;
export const alt = "pumper page on OUTCHOKE.LOL";
export const size = DONOR_OG_SIZE;

export default async function DonorOgImage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const page = await store.donorPage(key).catch(() => null);
  const d = page?.donor;

  // display arrives as "name (truncated@email)" — split so the card never
  // renders nested parens like "anon (anon (v***@gmail.com))"
  const parts = d ? /^(.*) \(([^()]*)\)$/.exec(d.display) : null;
  const name = d
    ? d.handle || (parts ? parts[1] : d.display)
    : key.slice(0, 12);
  const sub = d ? (d.handle ? (parts ? `${parts[1]} · ${parts[2]}` : "") : parts ? parts[2] : "") : undefined;
  const backed = new Set((page?.donations ?? []).map((x) => x.projectId)).size;

  return new ImageResponse(
    (
      <DonorOg
        name={name}
        sub={sub || undefined}
        totalUsd={(d?.totalCents ?? 0) / 100}
        votes={d?.votes ?? 0}
        projectsBacked={backed}
        lastTier={d?.lastTier}
      />
    ),
    { ...size, fonts: await getOgFonts() }
  );
}
