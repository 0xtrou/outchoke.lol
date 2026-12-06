import type { Metadata } from "next";
import { App } from "@/components/App";
import { store } from "@/lib/store";
import { fmtInt, toPower } from "@/lib/power";
import { SITE_URL } from "@/lib/site";
import { SEED } from "@/lib/seed";
import type { Snapshot } from "@/lib/types";

// D1 is only reachable per request (never at build): render on demand.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "THE RANKS — every product ranked by amount pumped",
  description:
    "the live leaderboard for anything with a url: who's #1, who's dethroning the house, who's ngmi. ranked by pump totals. choke with honor.",
  alternates: { canonical: "/ranks" },
  openGraph: {
    title: "THE RANKS · OUTCHOKE.LOL",
    description: "every product ranked by pump totals. live. brutal. hilarious.",
    type: "website",
  },
  twitter: { card: "summary_large_image", site: "@_solo_engineer" },
};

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

export default async function RanksPage() {
  const snap = await snapshot();
  const projects = snap.projects;
  const totalCents = projects.reduce((a, p) => a + p.usdCents, 0);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "THE RANKS — every product, one leaderboard",
    description: `every site ranked by pump totals. ${fmtInt(toPower(totalCents))} power pumped in the game.`,
    itemListElement: projects.slice(0, 30).map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      // internal details URL — describe OUR indexable graph here
      url: `${SITE_URL}/product/${p.id}/details`,
      name: `#${i + 1} ${p.name} — ${fmtInt(toPower(p.usdCents))} power pumped`,
    })),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <App initialView="ranks" initialSnapshot={snap} />
    </>
  );
}
