import type { Metadata } from "next";
import { App } from "@/components/App";
import { store } from "@/lib/store";
import { SEED } from "@/lib/seed";
import type { RankedProject } from "@/lib/types";

export const revalidate = 15;

export const metadata: Metadata = {
  title: "THE RANKS — every product ranked by USD pumped",
  description:
    "the live leaderboard for anything with a url: who's #1, who's dethroning the house, who's ngmi. ranked by real dollars. money talks, the rest walks.",
  alternates: { canonical: "/ranks" },
  openGraph: {
    title: "THE RANKS · OUTCHOKE.LOL",
    description: "every product ranked by usd pumped. live. brutal. hilarious.",
    type: "website",
  },
  twitter: { card: "summary_large_image" },
};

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

export default async function RanksPage() {
  const projects = await board();
  const totalCents = projects.reduce((a, p) => a + p.usdCents, 0);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "THE RANKS — every product, one leaderboard",
    description: `every .lol site ranked by usd pumped. $${(totalCents / 100).toLocaleString("en-US")} in the game.`,
    itemListElement: projects.slice(0, 30).map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `https://${p.domain}`,
      name: `#${i + 1} ${p.name} (${"$"}${(p.usdCents / 100).toLocaleString("en-US")})`,
    })),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <App initialView="ranks" />
    </>
  );
}
