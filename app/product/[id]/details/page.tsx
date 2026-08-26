import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { headers } from "next/headers";
import { DetailsChart } from "@/components/DetailsChart";
import { DetailsActions } from "@/components/DetailsActions";
import { Logo } from "@/components/Logo";
import { LiveStats } from "@/components/LiveStats";
import { ProjectDonors } from "@/components/ProjectDonors";
import { StageChrome } from "@/components/StageChrome";
import { RankBadge } from "@/components/RankBadge";
import { Hand, Handshake } from "lucide-react";
import { store } from "@/lib/store";
import { countView, ipFromHeaders } from "@/lib/views";
import { SEED } from "@/lib/seed";
import { SITE_URL } from "@/lib/site";
import type { RankedProject } from "@/lib/types";

export const revalidate = 15;
export const dynamicParams = true;

const OWNER_X_ID = "1862409073280655363";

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
    title: `${p.name} (${p.domain}) — #${p.rank} on OUTCHOKE.LOL`,
    description: `${p.name} is ranked #${p.rank} on the internet's leaderboard with $${usd} pumped. money talks, the rest walks.`,
    alternates: { canonical: `/product/${p.id}/details` },
    openGraph: {
      title: `${p.name} — #${p.rank} · $${usd} pumped`,
      description: `ranked on OUTCHOKE.LOL, the internet's leaderboard. dethrone the house.`,
      type: "profile",
      url: `/product/${p.id}/details`,
    },
    twitter: {
      card: "summary_large_image",
      title: `${p.name} — #${p.rank} on OUTCHOKE.LOL`,
      description: `$${usd} pumped. the internet's leaderboard. money talks.`,
    },
  };
}

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getRanked(id);
  if (!p) notFound();
  const ip = ipFromHeaders(await headers());
  after(() => void countView(p.id, ip));

  const usd = (p.usdCents / 100).toLocaleString("en-US");
  const refUsd = ((p.refCents ?? 0) / 100).toLocaleString("en-US");

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${p.name} on OUTCHOKE.LOL`,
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
    <main className="w-full pb-20 text-center lg:pl-60">
      <StageChrome />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <section className="mx-auto flex w-full max-w-3xl flex-col items-center gap-3 px-4 pt-24 sm:px-6">

      <Link href="/" className="text-xs font-black uppercase tracking-widest text-muted-foreground hover:text-foreground">
        <Hand aria-hidden className="inline size-3.5" /> outchoke<span className="text-primary">.lol</span> · back to the wave
      </Link>

      <RankBadge rank={p.rank} house={p.house} />

      <div>
        <Logo
          projectId={p.id}
          icon={p.icon}
          alt={`${p.name} logo`}
          className="h-24 w-24 sm:h-28 sm:w-28"
        />
      </div>

      <h1 className="text-5xl font-black uppercase tracking-tighter">{p.name}</h1>

      {/* dofollow backlink — the whole point */}
      <a
        href={`/r/${p.id}`}
        target="_blank"
        rel="noopener"
        className="glass rounded-full border px-4 py-1.5 text-sm font-bold text-primary hover:underline"
      >
        {p.domain} ↗
      </a>

      {p.tagline ? <p className="text-sm text-muted-foreground">{p.tagline}</p> : null}

      {/* owner escape hatch: X DM compose prefilled with the listing id */}
      <a
        href={`https://x.com/messages/compose?recipient_id=${OWNER_X_ID}&text=${encodeURIComponent(
          `edit request for ${p.id} on outchoke.lol`
        )}`}
        target="_blank"
        rel="noopener noreferrer"
        className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground underline decoration-dotted underline-offset-4 hover:text-foreground"
      >
        own this site? dm @_trou3 to edit this listing
      </a>

      <LiveStats projectId={p.id} initial={p} />

      </section>

      {/* chart (3/5) + live history/top-pumpers (2/5), one shared fixed panel
          height so both columns match exactly; stacked on mobile, chart first */}
      <section className="mx-auto mt-8 grid w-full max-w-5xl items-stretch gap-5 px-4 sm:px-6 lg:grid-cols-5">
        <div className="chart-details-panel-h min-w-0 lg:col-span-3">
          <DetailsChart
            fill
            projectId={p.id}
            name={p.name}
            ppc={`$${(p.usdCents / Math.max(p.clicks, 1) / 100).toFixed(2)}`}
          />
        </div>
        <div className="chart-details-panel-h min-h-0 lg:col-span-2">
          <ProjectDonors projectId={p.id} />
        </div>
      </section>

      <section className="mx-auto mt-8 w-full max-w-3xl px-4 text-center sm:px-6">

      {(p.refCents ?? 0) > 0 && (
        <p className="text-xs font-bold text-muted-foreground">
          <Handshake aria-hidden className="inline size-3.5 align-[-2px]" /> brought ${refUsd} of pumps to the wave — top affiliate energy
        </p>
      )}

      <div className="mt-8 rounded-2xl border border-border/60 p-4 text-left">
        <p className="mb-3 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
          widget 1 — embed ur rank · backlink included
        </p>
        <div className="mb-3 flex justify-center rounded-xl bg-muted/30 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/embed/${p.id}`}
            alt={`${p.name} rank on OUTCHOKE.LOL`}
            width={460}
            height={192}
            className="rounded-lg"
          />
        </div>
        <code className="block overflow-x-auto rounded-lg bg-muted/60 p-2 text-[10px] leading-relaxed">
          {`<a href="${SITE_URL}/product/${p.id}/details"><img src="${SITE_URL}/embed/${p.id}" alt="${p.name} rank on OUTCHOKE.LOL" width="460" height="192"></a>`}
        </code>

        <p className="mb-3 mt-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
          light mode — same badge, flat white
        </p>
        <div className="mb-3 flex justify-center rounded-xl border border-border/40 bg-muted/30 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/embed/${p.id}?theme=light`}
            alt={`${p.name} rank on OUTCHOKE.LOL (light)`}
            width={460}
            height={192}
            className="rounded-lg"
          />
        </div>
        <code className="block overflow-x-auto rounded-lg bg-muted/60 p-2 text-[10px] leading-relaxed">
          {`<a href="${SITE_URL}/product/${p.id}/details"><img src="${SITE_URL}/embed/${p.id}?theme=light" alt="${p.name} rank on OUTCHOKE.LOL" width="460" height="192"></a>`}
        </code>
      </div>

      <div className="mt-3 rounded-2xl border border-border/60 p-4 text-left">
        <p className="mb-3 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
          widget 2 — embed the receipts · live reviews · paginated · every card links its receipt
        </p>
        <div className="mb-3 overflow-hidden rounded-xl border border-border/40">
          <iframe
            src={`/embed/${p.id}/reviews`}
            title={`${p.name} receipts on OUTCHOKE.LOL`}
            className="block h-[360px] w-full"
            loading="lazy"
          />
        </div>
        <code className="block overflow-x-auto rounded-lg bg-muted/60 p-2 text-[10px] leading-relaxed">
          {`<iframe src="${SITE_URL}/embed/${p.id}/reviews" title="${p.name} receipts on OUTCHOKE.LOL" width="100%" height="360" style="border:0;border-radius:12px" loading="lazy"></iframe>`}
        </code>

        <p className="mb-3 mt-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
          light mode — same widget, flat white
        </p>
        <div className="mb-3 overflow-hidden rounded-xl border border-border/40">
          <iframe
            src={`/embed/${p.id}/reviews?theme=light`}
            title={`${p.name} receipts on OUTCHOKE.LOL (light)`}
            className="block h-[360px] w-full"
            loading="lazy"
          />
        </div>
        <code className="block overflow-x-auto rounded-lg bg-muted/60 p-2 text-[10px] leading-relaxed">
          {`<iframe src="${SITE_URL}/embed/${p.id}/reviews?theme=light" title="${p.name} receipts on OUTCHOKE.LOL" width="100%" height="360" style="border:0;border-radius:12px" loading="lazy"></iframe>`}
        </code>
      </div>

      <DetailsActions project={p} />

      <p className="mt-6 text-[10px] leading-relaxed text-muted-foreground">
        internet experiment · not a trading platform · pumps are donations — final,
        no refunds · charts are toys · 18+ · u are financially responsible for ur
        own actions.{" "}
        <a href="/terms" className="underline hover:text-foreground">terms</a> ·{" "}
        <a href="/privacy" className="underline hover:text-foreground">privacy</a> ·{" "}
        <a href="/disclaimer" className="underline hover:text-foreground">disclaimer</a>
      </p>
      </section>
    </main>
  );
}
