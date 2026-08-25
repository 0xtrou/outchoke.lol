import { store } from "@/lib/store";
import { SEED } from "@/lib/seed";
import type { Project, RankedProject, Totals } from "@/lib/types";

export interface OgData {
  project: Project | null;
  totals: Totals | undefined;
  rank: number;
  onBoard: boolean;
}

export async function loadOgData(id: string): Promise<OgData> {
  let project = SEED.find((s) => s.project.id === id)?.project ?? null;
  let totals = SEED.find((s) => s.project.id === id)?.totals;
  let rank = 0;
  let found: RankedProject | undefined;
  try {
    const all = await store.listProjects();
    found = all.find((x) => x.id === id);
    if (found) {
      project = found;
      rank = found.rank;
      totals = {
        usdCents: found.usdCents,
        votes: found.votes,
        clicks: found.clicks,
        views: found.views,
        linkClicks: found.linkClicks,
        pumpOpens: found.pumpOpens,
      };
    }
  } catch {
    /* fallback keeps seed meta */
  }
  return { project, totals, rank, onBoard: Boolean(found) };
}
