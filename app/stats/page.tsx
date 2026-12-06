import type { Metadata } from "next";
import { BarChart3, Hand } from "lucide-react";
import Link from "next/link";
import { StatsTable } from "@/components/StatsTable";
import { StageChrome } from "@/components/StageChrome";
import { store } from "@/lib/store";
import { fmtInt, toPower } from "@/lib/power";
import { SEED } from "@/lib/seed";
import type { RankedProject } from "@/lib/types";

// D1 is only reachable per request (never at build): render on demand.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "STATS — the whole wave in numbers",
  description:
    "system-wide metrics for the internet's scoreboard: total pumped, pumps, taps, views, engagements, the power index, and every project's numbers.",
  alternates: { canonical: "/stats" },
  openGraph: {
    title: "STATS · OUTCHOKE.LOL",
    description: "the whole wave in numbers. total pumped, pumps, chokes, views, engagements.",
    type: "website",
  },
  twitter: { card: "summary_large_image", site: "@_solo_engineer" },
};

async function board(): Promise<RankedProject[]> {
  try {
    const live = await store.listProjects();
    // empty board is REAL data post-purge — only a thrown fetch may fall back to SEED
    return live;
  } catch {
    /* demo fallback */
  }
  return SEED.map((s, i) => ({
    ...s.project,
    ...s.totals,
    engagements: s.totals.votes + s.totals.clicks + (s.totals.linkClicks ?? 0) + (s.totals.pumpOpens ?? 0),
    rank: i + 1,
  }));
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-border/60 bg-card/60 p-4 text-center">
      <div className="text-2xl font-black tabular-nums text-primary sm:text-3xl">{value}</div>
      <div className="mt-0.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
        {label}
      </div>
      {sub && <div className="mt-0.5 text-[10px] font-bold text-muted-foreground/70">{sub}</div>}
    </div>
  );
}

export default async function StatsPage() {
  const projects = await board();
  const sources = await store.visitSources(7).catch(() => [] as { src: string; n: number }[]);
  const totalCents = projects.reduce((a, p) => a + p.usdCents, 0);
  const totalVotes = projects.reduce((a, p) => a + p.votes, 0);
  const totalTaps = projects.reduce((a, p) => a + p.clicks, 0);
  const totalViews = projects.reduce((a, p) => a + (p.views ?? 0), 0);
  const totalEngagements = projects.reduce((a, p) => a + (p.engagements ?? 0), 0);
  const ppc = toPower(totalCents) / Math.max(totalTaps, 1);
  const top = projects[0];
  const fmtPwr = (n: number) => fmtInt(toPower(n));

  return (
    <>
      <StageChrome />
      <main className="page-shell">
      <div className="content-wide pb-20 pt-24">
      <Link
        href="/"
        className="text-xs font-black uppercase tracking-widest text-muted-foreground hover:text-foreground"
      >
        <Hand aria-hidden className="inline size-3.5" /> outchoke<span className="text-primary">.lol</span> · back to the wave
      </Link>

      <h1 className="mt-6 text-4xl font-black uppercase tracking-tighter sm:text-5xl">
        <BarChart3 aria-hidden className="inline size-6" /> stats
      </h1>
      <p className="mt-1 text-xs font-bold uppercase tracking-widest text-muted-foreground">
        the whole wave in numbers · refreshed every 30s
      </p>

      <div className="mt-8 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <Stat label="total power" value={fmtPwr(totalCents)} sub="all-time" />
        <Stat label="pumps" value={totalVotes.toLocaleString("en-US")} sub="all-time" />
        <Stat label="chokes" value={totalTaps.toLocaleString("en-US")} sub="price pressure" />
        <Stat label="views" value={totalViews.toLocaleString("en-US")} sub="impressions + page loads" />
        <Stat
          label="engagements"
          value={totalEngagements.toLocaleString("en-US")}
          sub="chokes + pumps + links + opens"
        />
        <Stat label="outchoke power" value={fmtInt(ppc)} sub="outchoke index" />
        <Stat label="projects" value={String(projects.length)} sub="on the board" />
        <Stat
          label="#1"
          value={top?.name ?? "—"}
          sub={top ? `${fmtPwr(top.usdCents)} power · rank held` : ""}
        />
      </div>

      <h2 className="mt-10 text-lg font-black uppercase tracking-tight">where traffic came from · 7d</h2>      <div className="mt-3 flex flex-wrap gap-1.5">
        {sources.length === 0 && (
          <span className="text-xs font-bold text-muted-foreground">
            beacon went live recently — sources show up as visits land
          </span>
        )}
        {sources.map((s) => (
          <span
            key={s.src}
            className="rounded-full border border-border/60 bg-card/60 px-3 py-1 text-[11px] font-bold text-muted-foreground"
          >
            {s.src} <span className="tabular-nums text-primary">{s.n.toLocaleString("en-US")}</span>
          </span>
        ))}
      </div>

      <h2 className="mt-10 text-lg font-black uppercase tracking-tight">every project</h2>
      <StatsTable projects={projects} />

      {(() => {
        const d = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
        return (
          <Link
            href="/day"
            className="mt-4 inline-block text-xs font-black uppercase tracking-widest text-primary hover:underline"
          >
            yesterday&apos;s recap · everything that moved, receipt by receipt ↗
          </Link>
        );
      })()}

      <p className="mt-8 text-[10px] leading-relaxed text-muted-foreground">
        engagements = chokes + pumps + outbound link clicks + gift-sheet opens. views = feed slide
        impressions + project page loads. all numbers update live from the same pipeline that runs
        the board.{" "}
        <Link href="/terms" className="underline hover:text-foreground">terms</Link> ·{" "}
        <Link href="/privacy" className="underline hover:text-foreground">privacy</Link> ·{" "}
        <Link href="/disclaimer" className="underline hover:text-foreground">disclaimer</Link>
      </p>
    </div>
      </main>
    </>
  );
}
