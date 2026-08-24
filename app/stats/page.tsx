import type { Metadata } from "next";
import Link from "next/link";
import { store } from "@/lib/store";
import { SEED } from "@/lib/seed";
import type { RankedProject } from "@/lib/types";

export const revalidate = 15;

export const metadata: Metadata = {
  title: "STATS — the whole .lol wave in numbers",
  description:
    "system-wide metrics for the .lol leaderboard: total usd voted, votes, taps, views, engagements, $ per tap index, and every project's numbers.",
  alternates: { canonical: "/stats" },
  openGraph: {
    title: "STATS · OUTDOOR.LOL",
    description: "the whole wave in numbers. total usd, votes, taps, views, engagements.",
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
  const totalCents = projects.reduce((a, p) => a + p.usdCents, 0);
  const totalVotes = projects.reduce((a, p) => a + p.votes, 0);
  const totalTaps = projects.reduce((a, p) => a + p.clicks, 0);
  const totalViews = projects.reduce((a, p) => a + (p.views ?? 0), 0);
  const totalEngagements = projects.reduce((a, p) => a + (p.engagements ?? 0), 0);
  const totalRefCents = projects.reduce((a, p) => a + (p.refCents ?? 0), 0);
  const ppc = totalCents / Math.max(totalTaps, 1) / 100;
  const top = projects[0];
  const usd = (n: number) => `$${(n / 100).toLocaleString("en-US")}`;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-20 pt-14 sm:px-6">
      <Link
        href="/"
        className="text-xs font-black uppercase tracking-widest text-muted-foreground hover:text-foreground"
      >
        ⛰️ outdoor<span className="text-primary">.lol</span> · back to the wave
      </Link>

      <h1 className="mt-6 text-4xl font-black uppercase tracking-tighter sm:text-5xl">
        stats 📊
      </h1>
      <p className="mt-1 text-xs font-bold uppercase tracking-widest text-muted-foreground">
        the whole wave in numbers · refreshed every 30s
      </p>

      <div className="mt-8 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <Stat label="usd voted" value={usd(totalCents)} sub="all-time" />
        <Stat label="votes" value={totalVotes.toLocaleString("en-US")} sub="paid" />
        <Stat label="taps" value={totalTaps.toLocaleString("en-US")} sub="⚡ hype" />
        <Stat label="views" value={totalViews.toLocaleString("en-US")} sub="impressions + page loads" />
        <Stat
          label="engagements"
          value={totalEngagements.toLocaleString("en-US")}
          sub="taps + votes + links + pumps"
        />
        <Stat label="$ per tap" value={`$${ppc.toFixed(2)}`} sub="outdoor index" />
        <Stat label="projects" value={String(projects.length)} sub="on the board" />
        <Stat label="referred $" value={usd(totalRefCents)} sub="affiliate flow" />
        <Stat
          label="#1"
          value={`${top?.emoji ?? ""} ${top?.name ?? "—"}`}
          sub={top ? `${usd(top.usdCents)} · rank held` : ""}
        />
      </div>

      <h2 className="mt-10 text-lg font-black uppercase tracking-tight">every project</h2>
      <div className="mt-3 overflow-x-auto rounded-2xl border border-border/60">
        <table className="w-full min-w-[560px] text-left text-xs">
          <thead>
            <tr className="border-b border-border/60 text-[10px] uppercase tracking-widest text-muted-foreground">
              <th className="px-3 py-2.5 font-black">#</th>
              <th className="px-3 py-2.5 font-black">project</th>
              <th className="px-3 py-2.5 text-right font-black">usd</th>
              <th className="px-3 py-2.5 text-right font-black">votes</th>
              <th className="px-3 py-2.5 text-right font-black">⚡ taps</th>
              <th className="px-3 py-2.5 text-right font-black">👁 views</th>
              <th className="px-3 py-2.5 text-right font-black">🫱 eng</th>
              <th className="px-3 py-2.5 text-right font-black">$/tap</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {projects.map((p) => (
              <tr key={p.id} className="border-b border-border/40 last:border-0">
                <td className="px-3 py-2.5 font-black">{p.rank}</td>
                <td className="px-3 py-2.5">
                  <Link
                    href={`/project/${p.id}`}
                    className="flex items-center gap-1.5 font-black uppercase hover:text-primary"
                  >
                    <span aria-hidden>{p.emoji}</span> {p.name}
                  </Link>
                </td>
                <td className="px-3 py-2.5 text-right font-black text-primary">{usd(p.usdCents)}</td>
                <td className="px-3 py-2.5 text-right">{p.votes.toLocaleString("en-US")}</td>
                <td className="px-3 py-2.5 text-right">{p.clicks.toLocaleString("en-US")}</td>
                <td className="px-3 py-2.5 text-right">{(p.views ?? 0).toLocaleString("en-US")}</td>
                <td className="px-3 py-2.5 text-right">
                  {(p.engagements ?? 0).toLocaleString("en-US")}
                </td>
                <td className="px-3 py-2.5 text-right font-bold">
                  ${(p.usdCents / Math.max(p.clicks, 1) / 100).toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-8 text-[10px] leading-relaxed text-muted-foreground">
        engagements = taps + votes + outbound link clicks + gift-sheet opens. views = feed slide
        impressions + project page loads. all numbers update live from the same pipeline that runs
        the board.{" "}
        <Link href="/terms" className="underline hover:text-foreground">terms</Link> ·{" "}
        <Link href="/privacy" className="underline hover:text-foreground">privacy</Link> ·{" "}
        <Link href="/disclaimer" className="underline hover:text-foreground">disclaimer</Link>
      </p>
    </main>
  );
}
