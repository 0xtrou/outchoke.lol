import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, ChevronRight, Hand } from "lucide-react";
import { StageChrome } from "@/components/StageChrome";
import { store } from "@/lib/store";
import { fmtInt, toPower } from "@/lib/power";

// D1 is only reachable per request (never at build): render on demand.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "RECAP — every day on the board",
  description:
    "the daily recaps: what got pumped, what got choked, and the receipts to prove it — one page per UTC day.",
  alternates: { canonical: "/day" },
};

/** /day — archive index for the dated recap pages. Newest first, capped at
 *  60 entries (older days stay crawlable via the per-day sitemap). */
export default async function DayIndexPage() {
  let entries: { date: string; pumped: number; pumps: number; chokes: number }[] = [];
  try {
    const first = await store.firstReceiptDay();
    if (first) {
      const todayUtc = new Date().toISOString().slice(0, 10);
      const days: string[] = [];
      let cur = first;
      for (let i = 0; i < 60 && cur < todayUtc; i++) {
        days.push(cur);
        const d = new Date(`${cur}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() + 1);
        cur = d.toISOString().slice(0, 10);
      }
      // fetch digests newest-first
      const results = await Promise.all(
        days.reverse().map(async (date) => {
          try {
            const digest = await store.dayDigest(date);
            if (!digest || digest.rows.length === 0) return null;
            return {
              date,
              pumped: digest.totals.usd,
              pumps: digest.totals.pumps,
              chokes: digest.totals.chokes,
            };
          } catch {
            return null;
          }
        })
      );
      entries = results.filter((r): r is NonNullable<typeof r> => r !== null);
    }
  } catch {
    /* fail open to empty list */
  }

  return (
    <>
      <StageChrome />
      <main className="page-shell">
        <div className="content-wide pb-20 pt-24">
          <Link
            href="/"
            className="text-xs font-black uppercase tracking-widest text-muted-foreground hover:text-foreground"
          >
            <Hand aria-hidden className="inline size-3.5" /> outchoke
            <span className="text-primary">.lol</span> · back to the wave
          </Link>

          <h1 className="mt-6 text-4xl font-black uppercase tracking-tighter sm:text-5xl">
            <CalendarDays aria-hidden className="inline size-6" /> recap
          </h1>
          <p className="mt-1 text-xs font-bold uppercase tracking-widest text-muted-foreground">
            one page per utc day · every pump, every choke, every receipt
          </p>

          {entries.length === 0 ? (
            <p className="mt-10 text-sm font-bold text-muted-foreground">
              no recaps yet — the first day with receipts starts the archive.
            </p>
          ) : (
            <ul className="mt-8 flex flex-col gap-2">
              {entries.map((e) => (
                <li key={e.date}>
                  <Link
                    href={`/day/${e.date}`}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-border/60 bg-card/60 px-4 py-3 transition-colors hover:border-primary/40"
                  >
                    <span className="flex items-baseline gap-3">
                      <span className="font-black tabular-nums">{e.date}</span>
                      <span className="hidden text-[11px] font-bold uppercase tracking-widest text-muted-foreground sm:inline">
                        {e.pumps.toLocaleString("en-US")} pumps ·{" "}
                        {e.chokes.toLocaleString("en-US")} chokes
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      {e.pumped > 0 && (
                        <span className="font-black tabular-nums text-primary">
                          {fmtInt(toPower(e.pumped))} power
                        </span>
                      )}
                      <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </>
  );
}
