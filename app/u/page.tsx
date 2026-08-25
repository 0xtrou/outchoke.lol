import type { Metadata } from "next";
import Link from "next/link";
import { SiteNav } from "@/components/SiteNav";
import { store } from "@/lib/store";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "DONOR RANKS — every product, one leaderboard",
  description:
    "the people funding the wave: ranked by real dollars voted. truncated emails only, handles optional.",
};

export default async function DonorRanksPage() {
  const donors = await store.donorBoard(100).catch(() => []);
  const raised = donors.reduce((a, d) => a + d.total_cents, 0) / 100;

  return (
    <main className="mx-auto min-h-dvh w-full max-w-3xl px-4 pb-8 pt-24">
      <SiteNav />
      <h1 className="text-glow text-center text-3xl font-black uppercase tracking-tighter">
        donor ranks 🤝
      </h1>
      <p className="mt-1 text-center text-sm font-bold text-muted-foreground">
        {donors.length} donators · ${raised.toLocaleString("en-US")} raised · emails always
        truncated, never shown in full
      </p>

      <div className="mt-6 overflow-hidden rounded-2xl border border-border/60">
        <table className="w-full text-left text-sm">
          <thead className="bg-background/60 text-[10px] uppercase tracking-widest text-muted-foreground">
            <tr>
              <th className="px-3 py-2.5">#</th>
              <th className="px-3 py-2.5">donator</th>
              <th className="px-3 py-2.5 text-right">voted</th>
              <th className="hidden px-3 py-2.5 text-right sm:table-cell">votes</th>
              <th className="hidden px-3 py-2.5 text-right sm:table-cell">last tier</th>
            </tr>
          </thead>
          <tbody>
            {donors.map((d) => {
              const name = d.handle ? `${d.handle} (${d.display})` : d.display;
              return (
                <tr key={d.donor_key} className="border-t border-border/40 hover:bg-background/40">
                  <td className="px-3 py-2.5 font-black tabular-nums">{d.rank}</td>
                  <td className="px-3 py-2.5 font-bold">
                    <Link href={`/u/${d.donor_key}`} className="hover:text-primary">
                      {name}
                    </Link>
                  </td>
                  <td className="px-3 py-2.5 text-right font-black tabular-nums text-primary">
                    ${(d.total_cents / 100).toLocaleString("en-US")}
                  </td>
                  <td className="hidden px-3 py-2.5 text-right tabular-nums sm:table-cell">
                    {d.votes}
                  </td>
                  <td className="hidden px-3 py-2.5 text-right uppercase sm:table-cell">
                    {d.last_tier || "—"}
                  </td>
                </tr>
              );
            })}
            {!donors.length && (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-muted-foreground">
                  no donations yet. be the first whale.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="mt-4 text-center text-xs text-muted-foreground">
        want on this board?{" "}
        <Link href="/" className="font-bold text-primary underline">
          vote with usd
        </Link>
      </p>
    </main>
  );
}
