import { ImageResponse } from "next/og";
import { getOgFonts } from "@/lib/og-font";
import { DonorOg, DONOR_OG_SIZE } from "@/components/og/DonorOg";
import { store } from "@/lib/store";
import { toPower } from "@/lib/power";

// node runtime: revalidate is ignored on edge → image frozen at build time
// D1 is only reachable per request (never at build): render on demand.
export const dynamic = "force-dynamic";
export const alt = "pumper ranks on OUTCHOKE.LOL";
export const size = DONOR_OG_SIZE;

export default async function DonorRanksOgImage() {
  const donors = await store.donorBoard(100).catch(() => []);
  const top = donors[0];
  const raised = toPower(donors.reduce((a, d) => a + d.total_cents, 0));

  return new ImageResponse(
    (
      <DonorOg
        name={top?.who || "no pumpers yet"}
        rank={top?.rank}
        totalPower={raised}
        votes={donors.reduce((a, d) => a + d.votes, 0)}
        projectsBacked={new Set(donors.map((d) => d.donor_key)).size}
        lastTier={top?.last_tier}
      />
    ),
    { ...size, fonts: await getOgFonts() }
  );
}
