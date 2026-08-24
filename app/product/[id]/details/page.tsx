import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DetailsChart } from "@/components/DetailsChart";
import { DetailsActions } from "@/components/DetailsActions";
import { store } from "@/lib/store";
import { SEED } from "@/lib/seed";
import type { RankedProject } from "@/lib/types";

export const revalidate = 15;
export const dynamicParams = true;

const MEDALS = ["🥇", "🥈", "🥉"];

async function getRanked(id: string): Promise<RankedProject | null> {
  try {
    await store.ensureInit();
    const all = await store.listProjects();
    return all.find((p) => p.id === id) ?? null;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const p = await getRanked(id);
  if (!p) return { title: "not on the board" };
  const usd = (p.usdCents / 100).toLocaleString("en-US");
  return {
    title: `${p.name} (${p.domain}) — #${p.rank} on OUTDOOR.LOL`,
    description: `${p.name} is ranked #${p.rank} on the .lol leaderboard with $${usd} voted. money talks, .lol walks.`,
    alternates: { canonical: `/product/${p.id}/details` },
    openGraph: {
      title: `${p.name} — #${p.rank} · $${usd} voted`,
      description: `ranked on OUTDOOR.LOL, the .lol leaderboard. dethrone the house.`,
      type: "profile",
      url: `/product/${p.id}/details`,
    },
    twitter: {
      card: "summary_large_image",
      title: `${p.name} — #${p.rank} on OUTDOOR.LOL`,
      description: `$${usd} voted. the .lol leaderboard. money talks.`,
    },
  };
}

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getRanked(id);
  if (!p) notFound();

  const usd = (p.usdCents / 100).toLocaleString("en-US");
  const refUsd = ((p.refCents ?? 0) / 100).toLocaleString("en-US");

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${p.name} on OUTDOOR.LOL`,
    item: {
      "@type": "ListItem",
      position: p.rank,
      item: {
        "@type": "WebSite",
        name: p.name,
        url: `https://${p.domain}`,
        description: p.tagline,
      },
    },
  };

  return (
    <main className="w-full pb-20 text-center">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <section className="mx-auto flex w-full max-w-2xl flex-col items-center gap-3 px-4 pt-14 sm:px-6">

      <Link href="/" className="text-xs font-black uppercase tracking-widest text-muted-foreground hover:text-foreground">
        ⛰️ outdoor<span className="text-primary">.lol</span> · back to the wave
      </Link>

      <div className="rounded-full border border-border/60 px-3 py-1 text-xs font-black uppercase tracking-widest">
        {MEDALS[p.rank - 1] ?? null} rank #{p.rank} {p.house ? "· the house" : ""}
      </div>

      <div className="text-8xl" aria-hidden>
        {p.emoji}
      </div>

      <h1 className="text-5xl font-black uppercase tracking-tighter">{p.name}</h1>

      {/* dofollow backlink — the whole point */}
      <a
        href={`https://${p.domain}?ref=outdoor.lol`}
        target="_blank"
        rel="noopener"
        className="glass rounded-full border px-4 py-1.5 text-sm font-bold text-primary hover:underline"
      >
        {p.domain} ↗
      </a>

      {p.tagline ? <p className="text-sm text-muted-foreground">{p.tagline}</p> : null}

      <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        <div className="rounded-2xl border border-border/60 p-3">
          <div className="text-2xl font-black tabular-nums text-primary">${usd}</div>
          <div className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">usd voted</div>
        </div>
        <div className="rounded-2xl border border-border/60 p-3">
          <div className="text-2xl font-black tabular-nums">{p.votes.toLocaleString("en-US")}</div>
          <div className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">votes</div>
        </div>
        <div className="rounded-2xl border border-border/60 p-3">
          <div className="text-2xl font-black tabular-nums">⚡{p.clicks.toLocaleString("en-US")}</div>
          <div className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">taps</div>
        </div>
        <div className="rounded-2xl border border-border/60 p-3">
          <div className="text-2xl font-black tabular-nums">👁{(p.views ?? 0).toLocaleString("en-US")}</div>
          <div className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">views</div>
        </div>
        <div className="rounded-2xl border border-border/60 p-3">
          <div className="text-2xl font-black tabular-nums">🫱{(p.engagements ?? 0).toLocaleString("en-US")}</div>
          <div className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">engagements</div>
        </div>
      </div>

      <DetailsActions project={p} clicks={p.clicks} />

      </section>

      <section className="mx-auto mt-8 w-[min(96vw,1180px)]">
        <DetailsChart
          projectId={p.id}
          name={p.name}
          ppc={`$${(p.usdCents / Math.max(p.clicks, 1) / 100).toFixed(2)}`}
        />
      </section>

      <section className="mx-auto mt-8 w-full max-w-2xl px-4 text-center sm:px-6">

      {(p.refCents ?? 0) > 0 && (
        <p className="text-xs font-bold text-muted-foreground">
          🤝 brought ${refUsd} of votes to the wave — top affiliate energy
        </p>
      )}

      <Link
        href={`/?ref=${p.id}`}
        className="pump-pulse mt-4 rounded-full bg-primary px-10 py-3.5 text-base font-black uppercase tracking-tight text-primary-foreground"
      >
        pump {p.name} 💸
      </Link>

      <div className="mt-8 rounded-2xl border border-border/60 p-4 text-left">
        <p className="mb-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
          embed ur rank (backlink included)
        </p>
        <code className="block overflow-x-auto rounded-lg bg-muted/60 p-2 text-[10px] leading-relaxed">
          {`<a href="https://outdoor.lol/product/${p.id}/details"><img src="https://outdoor.lol/embed/${p.id}" alt="${p.name} rank on OUTDOOR.LOL" width="280" height="84"></a>`}
        </code>
      </div>

      <p className="mt-6 text-[10px] leading-relaxed text-muted-foreground">
        votes are donations. no refunds. 18+. experiment — no financial responsibility.{" "}
        <a href="/terms" className="underline hover:text-foreground">terms</a> ·{" "}
        <a href="/privacy" className="underline hover:text-foreground">privacy</a> ·{" "}
        <a href="/disclaimer" className="underline hover:text-foreground">disclaimer</a>
      </p>
      </section>
    </main>
  );
}
