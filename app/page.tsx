import { App } from "@/components/App";
import { withBase } from "@/lib/base-path";
import { store } from "@/lib/store";
import { fmtInt, toPower } from "@/lib/power";
import { SITE_URL } from "@/lib/site";
import { SEED } from "@/lib/seed";
import type { Snapshot } from "@/lib/types";

// D1 is only reachable per request (never at build): render on demand.
export const dynamic = "force-dynamic";

async function snapshot(): Promise<Snapshot> {
  try {
    const [projects, lastEventId] = await Promise.all([
      store.listProjects(),
      store.latestEventId().catch(() => 0),
    ]);
    // empty board is REAL data post-purge — only a thrown fetch may fall back to SEED
    return { projects, viewers: 0, lastEventId, ts: Date.now() };
  } catch {
    /* seed fallback */
  }
  return {
    projects: SEED.map((s, i) => ({ ...s.project, ...s.totals, rank: i + 1 })),
    viewers: 0,
    lastEventId: 0,
    ts: Date.now(),
  };
}

export default async function Page() {
  const snap = await snapshot();
  const projects = snap.projects;
  const totalCents = projects.reduce((a, p) => a + p.usdCents, 0);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "OUTCHOKE.LOL — the internet's leaderboard",
    description: `the wave ranked by pump totals. ${fmtInt(toPower(totalCents))} power pumped in the game.`,
    numberOfItems: projects.length,
    itemListElement: projects.slice(0, 10).map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      // internal details URL — structured data must describe OUR indexable
      // graph, not donate the clearest signal to the listed domains.
      url: `${SITE_URL}/product/${p.id}/details`,
      name: `${p.name} (${p.domain}) — ${fmtInt(toPower(p.usdCents))} power pumped`,
    })),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <App initialView="feed" initialSnapshot={snap} />
      {/* Crawlable internal links — the feed renders client-side, so this
          sr-only nav gives crawlers (and screen readers) the full board. */}
      <nav className="sr-only" aria-label="the board">
        <a href={withBase("/ranks")}>the ranks — the internet's leaderboard ranked by pump totals</a>
        <a href={withBase("/stats")}>stats — the whole wave in numbers</a>
        {projects.map((p) => (
          <a key={p.id} href={withBase(`/product/${p.id}/details`)}>
            {p.name} ({p.domain}) — rank #{p.rank}, {fmtInt(toPower(p.usdCents))} power pumped
          </a>
        ))}
      </nav>
    </>
  );
}
