import { ImageResponse } from "next/og";
import { ProjectOg, OG_SIZE } from "@/components/og/ProjectOg";
import { loadOgData } from "@/lib/ogData";
import { getOgFonts } from "@/lib/og-font";

// node runtime: revalidate is ignored on edge → image frozen at build time
// D1 is only reachable per request (never at build): render on demand.
export const dynamic = "force-dynamic";
export const alt = "rank + live stats on OUTCHOKE.LOL";
export const size = OG_SIZE;

export default async function ProjectDetailsOgImage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { project, totals, rank, onBoard, logoDataUri, rating } = await loadOgData(id);
  return new ImageResponse(
    <ProjectOg
      project={project}
      totals={totals}
      rank={rank}
      onBoard={onBoard}
      logoDataUri={logoDataUri}
      rating={rating}
    />,
    { ...size, fonts: await getOgFonts() }
  );
}
