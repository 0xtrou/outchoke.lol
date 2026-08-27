import { App } from "@/components/App";
import { store } from "@/lib/store";
import { SEED } from "@/lib/seed";
import type { RankedProject } from "@/lib/types";

export const revalidate = 15;

async function board(): Promise<RankedProject[]> {
  try {
    await store.ensureInit();
    const live = await store.listProjects();
    if (live.length) return live;
  } catch {
    /* demo fallback */
  }
  return SEED.map((s, i) => ({ ...s.project, ...s.totals, rank: i + 1 }));
}

export default async function Page() {
  const projects = await board();
  const totalCents = projects.reduce((a, p) => a + p.usdCents, 0);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "OUTCHOKE.LOL — the internet's leaderboard",
    description: `the .lol wave ranked by pump totals. $${(totalCents / 100).toLocaleString("en-US")} in the game.`,
    numberOfItems: projects.length,
    itemListElement: projects.slice(0, 10).map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `https://${p.domain}`,
      name: `${p.name} (${p.domain}) — $${(p.usdCents / 100).toLocaleString("en-US")} pumped`,
    })),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <App initialView="feed" />
      {/* Crawlable internal links — the feed renders client-side, so this
          sr-only nav gives crawlers (and screen readers) the full board. */}
      <nav className="sr-only" aria-label="the board">
        <a href="/ranks">the ranks — the internet's leaderboard ranked by pump totals</a>
        <a href="/stats">stats — the whole .lol wave in numbers</a>
        {projects.map((p) => (
          <a key={p.id} href={`/product/${p.id}/details`}>
            {p.name} ({p.domain}) — rank #{p.rank}, ${(p.usdCents / 100).toLocaleString("en-US")} pumped
          </a>
        ))}
      </nav>
    </>
  );
}
