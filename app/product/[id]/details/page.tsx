import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { headers } from "next/headers";
import { DetailsChart } from "@/components/DetailsChart";
import { DetailsActions } from "@/components/DetailsActions";
import { LegalNote } from "@/components/LegalNote";
import { Logo } from "@/components/Logo";
import { LiveStats } from "@/components/LiveStats";
import { ProjectDonors } from "@/components/ProjectDonors";
import { StageChrome } from "@/components/StageChrome";
import { RankBadge } from "@/components/RankBadge";
import { CopyBlock } from "@/components/CopyBlock";
import { Hand, Star } from "lucide-react";
import { store } from "@/lib/store";
import { fmtInt, toPower } from "@/lib/power";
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
  const pwrVal = fmtInt(toPower(p.usdCents));
  const rating = (await store.projectRating(p.id).catch(() => null)) ?? { n: 0, avg: 0 };
  const stars =
    rating.n >= 3
      ? ` Real users rate it ${rating.avg.toFixed(1)}/5 across ${rating.n.toLocaleString("en-US")} receipt-backed reviews.`
      : "";
  return {
    title: `${p.name} (${p.domain}) — #${p.rank} on OUTCHOKE.LOL`,
    description: `${p.name} is ranked #${p.rank} on the internet's scoreboard with ${pwrVal} power pumped.${stars} choke with honor, outlast the rest.`,
    alternates: { canonical: `/product/${p.id}/details` },
    openGraph: {
      title: `${p.name} — #${p.rank} on OUTCHOKE.LOL`,
      description: `${pwrVal} power pumped. ranked by pump totals. dethrone the house.`,
      type: "profile",
      url: `/product/${p.id}/details`,
    },
    twitter: {
      card: "summary_large_image",
      site: "@_solo_engineer",
      title: `${p.name} — #${p.rank} on OUTCHOKE.LOL`,
      description: `${pwrVal} power pumped. the internet's scoreboard. outlast the ones who fold.`,
    },
  };
}

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getRanked(id);
  if (!p) notFound();
  const ip = ipFromHeaders(await headers());
  after(() => void countView(p.id, ip));
  // real user ratings off the receipts ledger; n>=3 before we show or mark up
  const rating = await store.projectRating(p.id);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${p.name} on OUTCHOKE.LOL`,
    url: `${SITE_URL}/product/${p.id}/details`,
    item: {
      "@type": "ListItem",
      position: p.rank,
      item: {
        "@type": "WebSite",
        name: p.name,
        url: `https://${p.domain}`,
        description: p.tagline,
        ...(rating.n >= 3
          ? {
              aggregateRating: {
                "@type": "AggregateRating",
                ratingValue: rating.avg,
                reviewCount: rating.n,
                bestRating: 5,
                worstRating: 1,
              },
            }
          : {}),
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

      <a
        href={`/r/${p.id}`}
        target="_blank"
        rel="noopener nofollow sponsored"
        className="glass rounded-full border px-4 py-1.5 text-sm font-bold text-primary hover:underline"
      >
        {p.domain} ↗
      </a>

      {rating.n >= 3 && (
        <div className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
          <Star aria-hidden className="size-3.5 fill-primary text-primary" />
          <span className="tabular-nums">{rating.avg.toFixed(1)}</span>
          <span>· {rating.n.toLocaleString("en-US")} ratings from real receipts</span>
        </div>
      )}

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
        own this site? dm @_solo_engineer to edit this listing
      </a>

      <LiveStats projectId={p.id} initial={p} />

      </section>

      {/* chart — own standalone full-width breakout panel (sized wrapper,
          island fills it via `fill`; the wrapper carries the height utility
          because h-full on the chart root would out-rank it in CSS order) */}
      <section className="mt-8 w-full">
        <div className="chart-details-panel-h mx-auto w-[min(96vw,1180px)] min-w-0">
          <DetailsChart
            fill
            projectId={p.id}
            name={p.name}
            ppc={fmtInt(toPower(p.usdCents) / Math.max(p.clicks, 1))}
          />
        </div>
      </section>

      {/* tabbed live history + top pumpers — full-width section under the
          chart; no fixed height: tables scale to their page of rows */}
      <section className="mx-auto mt-8 flex w-full max-w-5xl flex-col px-4 sm:px-6">
        <ProjectDonors projectId={p.id} />
      </section>

      <section className="mx-auto mt-8 w-full max-w-3xl px-4 text-center sm:px-6">

      {(p.refCents ?? 0) > 0 && null}

      <div className="mt-8 rounded-2xl border border-border/60 p-4 text-left">
        <p className="mb-3 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
          widget 1 — embed your rank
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
        <CopyBlock
          label="rank badge"
          code={`<a href="${SITE_URL}/product/${p.id}/details"><img src="${SITE_URL}/embed/${p.id}" alt="${p.name} rank on OUTCHOKE.LOL" width="460" height="192"></a>`}
        />
        <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
          embed shows your live rank — search engines treat it like any old widget
        </p>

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
        <CopyBlock
          label="light rank badge"
          code={`<a href="${SITE_URL}/product/${p.id}/details"><img src="${SITE_URL}/embed/${p.id}?theme=light" alt="${p.name} rank on OUTCHOKE.LOL" width="460" height="192"></a>`}
        />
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
        <CopyBlock
          label="reviews widget"
          code={`<iframe src="${SITE_URL}/embed/${p.id}/reviews" title="${p.name} receipts on OUTCHOKE.LOL" width="100%" height="360" style="border:0;border-radius:12px" loading="lazy"></iframe>`}
        />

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
        <CopyBlock
          label="light reviews widget"
          code={`<iframe src="${SITE_URL}/embed/${p.id}/reviews?theme=light" title="${p.name} receipts on OUTCHOKE.LOL" width="100%" height="360" style="border:0;border-radius:12px" loading="lazy"></iframe>`}
        />
      </div>

      <DetailsActions project={p} />

      <LegalNote className="mt-6" />
      </section>
    </main>
  );
}
