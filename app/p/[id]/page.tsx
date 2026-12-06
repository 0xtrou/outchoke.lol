import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { headers } from "next/headers";
import { App } from "@/components/App";
import { store } from "@/lib/store";
import { fmtInt, toPower } from "@/lib/power";
import { countView, countSearchClick, ipFromHeaders } from "@/lib/views";
import { SEED } from "@/lib/seed";
import type { Snapshot } from "@/lib/types";

// D1 is only reachable per request (never at build): render on demand.
export const dynamic = "force-dynamic";
export const dynamicParams = true;

async function boardSnapshot(): Promise<Snapshot> {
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
    projects: SEED.map((s, i) => ({
      ...s.project,
      ...s.totals,
      engagements: s.totals.votes + s.totals.clicks,
      rank: i + 1,
    })),
    viewers: 0,
    lastEventId: 0,
    ts: Date.now(),
  };
}

/**
 * The TikTok view of one product: the full feed, opened on this project's
 * slide. This is the canonical share URL — every card has its own address.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const p = (await boardSnapshot()).projects.find((x) => x.id === id) ?? null;
  if (!p) return { title: "not on the board" };
  const pwrVal = fmtInt(toPower(p.usdCents));
  const rating = (await store.projectRating(p.id).catch(() => null)) ?? { n: 0, avg: 0 };
  const stars = rating.n >= 3 ? ` rated ${rating.avg.toFixed(1)}/5 across ${rating.n.toLocaleString("en-US")} real-receipt ratings —` : "";
  return {
    title: `${p.name} — #${p.rank} on OUTCHOKE.LOL`,
    description: `watch ${p.name}'s pump on the OUTCHOKE.LOL feed — live candles, live effects, live ranks.${stars}`,
    alternates: { canonical: `/p/${p.id}` },
    openGraph: {
      title: `${p.name} — #${p.rank} on OUTCHOKE.LOL`,
      description: `${pwrVal} power pumped. live feed view with effects and candles.`,
      type: "video.other",
      url: `/p/${p.id}`,
    },
    twitter: { card: "summary_large_image", site: "@_solo_engineer" },
  };
}

export default async function FeedProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const snap = await boardSnapshot();
  const p = snap.projects.find((x) => x.id === id);
  if (!p) notFound();
  const ip = ipFromHeaders(await headers());
  after(() => void countView(p.id, ip));
  // Search→click arrival: search-palette links carry ?src=search. Observed
  // server-side at render — same no-beacon contract as countView.
  const sp = await searchParams;
  if (sp.src === "search") after(() => void countSearchClick(p.id, ip));
  return <App initialView="feed" initialFocusId={p.id} initialSnapshot={snap} />;
}
