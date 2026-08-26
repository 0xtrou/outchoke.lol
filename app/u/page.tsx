import type { Metadata } from "next";
import Link from "next/link";
import { StageChrome } from "@/components/StageChrome";
import { store } from "@/lib/store";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "PUMPER RANKS — every product, one leaderboard",
  description:
    "the people pumping the wave: ranked by real dollars pumped. truncated emails only, handles optional.",
};

export default async function DonorRanksPage() {
  const donors = await store.donorBoard(100).catch(() => []);
  const raised = donors.reduce((a, d) => a + d.total_cents, 0) / 100;

  return (
    <>
      <StageChrome />
      <main className="min-h-dvh w-full lg:pl-60">
      <div className="mx-auto w-full max-w-3xl px-4 pb-8 pt-24">
      <h1 className="text-glow text-center text-3xl font-black uppercase tracking-tighter">
        pumper ranks 🤝
      </h1>
      <p className="mt-1 text-center text-sm font-bold text-muted-foreground">
        {donors.length} pumpers · ${raised.toLocaleString("en-US")} pumped · emails always
        truncated, never shown in full
      </p>

      <div className="mt-6 overflow-hidden rounded-2xl border border-border/60">
        <table className="w-full text-left text-sm">
          <thead className="bg-background/60 text-[10px] uppercase tracking-widest text-muted-foreground">
            <tr>
              <th className="px-3 py-2.5">#</th>
              <th className="px-3 py-2.5">pumper</th>
              <th className="px-3 py-2.5 text-right">pumped</th>
              <th className="hidden px-3 py-2.5 text-right sm:table-cell">pumps</th>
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
                  no pumps yet. be the first whale.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="mt-4 text-center text-xs text-muted-foreground">
        want on this board?{" "}
        <Link href="/" className="font-bold text-primary underline">
          pump with usd
        </Link>
      </p>
    </div>
      </main>
    </>
  );
}
