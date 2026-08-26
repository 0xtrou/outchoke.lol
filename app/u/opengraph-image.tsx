import { ImageResponse } from "next/og";
import { getOgFonts } from "@/lib/og-font";
import { DonorOg, DONOR_OG_SIZE } from "@/components/og/DonorOg";
import { store } from "@/lib/store";

// node runtime: revalidate is ignored on edge → image frozen at build time
export const revalidate = 60;
export const alt = "pumper ranks on OUTCHOKE.LOL";
export const size = DONOR_OG_SIZE;

export default async function DonorRanksOgImage() {
  const donors = await store.donorBoard(100).catch(() => []);
  const top = donors[0];
  const raised = donors.reduce((a, d) => a + d.total_cents, 0) / 100;

  return new ImageResponse(
    (
      <DonorOg
        name={top ? (top.handle ? `${top.handle} (${top.display})` : top.display) : "no pumpers yet"}
        rank={top?.rank}
        totalUsd={raised}
        votes={donors.reduce((a, d) => a + d.votes, 0)}
        projectsBacked={new Set(donors.map((d) => d.donor_key)).size}
        lastTier={top?.last_tier}
      />
    ),
    { ...size, fonts: await getOgFonts() }
  );
}
