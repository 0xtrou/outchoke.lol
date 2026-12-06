import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Hand, Star } from "lucide-react";
import { StageChrome } from "@/components/StageChrome";
import { TimeStamp } from "@/lib/time";
import { receiptHref } from "@/lib/receipts"; // server-clean source — time.tsx re-export is client-tagged
import { store } from "@/lib/store";
import { fmtInt, toPower } from "@/lib/power";
import { SITE_URL } from "@/lib/site";

// D1 is only reachable per request (never at build): render on demand.
export const dynamic = "force-dynamic";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseDay(s: string): string | null {
  if (!DATE_RE.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) return null;
  const today = new Date().toISOString().slice(0, 10);
  if (s > today) return null; // no future days
  return s;
}

function prevDay(s: string): string {
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function nextDay(s: string): string {
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

async function loadData(date: string) {
  return store.dayDigest(date);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ date: string }>;
}): Promise<Metadata> {
  const { date } = await params;
  if (!parseDay(date)) notFound();
  return {
    title: `THE DAY · ${date}`,
    description: `everything that moved on outchoke.lol on ${date}: pumps, chokes, and the receipts to prove it.`,
    alternates: { canonical: `/day/${date}` },
    openGraph: { title: `the day ${date} · OUTCHOKE.LOL`, type: "article" },
    twitter: { card: "summary_large_image", site: "@_solo_engineer" },
  };
}

export default async function DayPage({
  params,
}: {
  params: Promise<{ date: string }>;
}) {
  const { date } = await params;
  if (!parseDay(date)) notFound();
  const digest = await loadData(date);
  // an empty day is a real 404 — never ship a blank recap template
  if (!digest || digest.rows.length === 0) notFound();

  const pwrTotal = fmtInt(toPower(digest.totals.usd));

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `outchoke.lol — the day ${date}`,
    datePublished: date,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: digest.rows.length,
      itemListElement: digest.rows.slice(0, 30).map((r, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: `${SITE_URL}${receiptHref(r.kind, r.rid) ?? `/receipts/${r.rid}`}`,
        name: `${r.who} pumped ${fmtInt(toPower(r.cents))} power into ${r.projectId} — "${r.msg.slice(0, 60)}"`,
      })),
    },
  };

  return (
    <>
      <StageChrome />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <main className="page-shell">
        <div className="content-wide pb-20 pt-24">
          <Link
            href="/stats"
            className="text-xs font-black uppercase tracking-widest text-muted-foreground hover:text-foreground"
          >
            <Hand aria-hidden className="inline size-3.5" /> outchoke<span className="text-primary">.lol</span> · stats
          </Link>

          <h1 className="mt-6 text-4xl font-black uppercase tracking-tighter sm:text-5xl">
            <CalendarDays aria-hidden className="inline size-6" /> the day · {date}
          </h1>
          <p className="mt-1 text-xs font-bold uppercase tracking-widest text-muted-foreground">
            {pwrTotal} power pumped · {digest.totals.pumps.toLocaleString("en-US")} pumps ·{" "}
            {digest.totals.chokes.toLocaleString("en-US")} chokes — every number a receipt
          </p>

          {digest.projects.length > 0 && (
            <div className="mt-8 flex flex-wrap gap-1.5">
              {digest.projects.map((p) => (
                <Link
                  key={p.id}
                  href={`/product/${p.id}/details`}
                  className="rounded-full border border-border/60 bg-card/60 px-3 py-1 text-[11px] font-bold text-muted-foreground hover:text-foreground"
                >
                  {p.id}{" "}
                  <span className="tabular-nums text-primary">
                    {fmtInt(toPower(p.cents))}
                  </span>{" "}
                  ×{p.n}
                </Link>
              ))}
            </div>
          )}

          <ul className="mt-8 flex flex-col gap-2.5">
            {digest.rows.map((r) => (
              <li key={r.rid}>
                <Link
                  href={receiptHref(r.kind, r.rid) ?? "#"} // digest rows always carry rid
                  className="block rounded-2xl border border-border/60 bg-card/60 p-4 transition-colors hover:border-primary/40"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-black">
                      {r.kind === "vote" ? (
                        <>pumped {fmtInt(toPower(r.cents))} power</>
                      ) : (
                        <>choked</>
                      )}
                      {r.tier ? ` · ${r.tier}` : ""}
                    </span>
                    <TimeStamp ts={r.ts} className="shrink-0 text-[10px] font-bold uppercase text-muted-foreground" />
                  </div>
                  <blockquote className="mt-1.5 border-l-2 border-border pl-3 text-sm italic text-muted-foreground">
                    “{r.msg}”
                  </blockquote>
                  <div className="mt-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    <span>{r.who}</span>
                    <span>·</span>
                    <span className="text-foreground">{r.projectId}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>

          <nav className="mt-8 flex items-center justify-between text-xs font-black uppercase tracking-widest">
            <Link href={`/day/${prevDay(date)}`} className="text-muted-foreground hover:text-foreground">
              ← {prevDay(date)}
            </Link>
            <Link
              href={`/day/${nextDay(date)}`}
              className={
                nextDay(date) <= new Date().toISOString().slice(0, 10)
                  ? "text-muted-foreground hover:text-foreground"
                  : "pointer-events-none opacity-30"
              }
            >
              {nextDay(date)} →
            </Link>
          </nav>

          <p className="mt-10 flex items-center gap-1.5 text-[10px] font-bold text-muted-foreground">
            <Star aria-hidden className="size-3" /> receipts are tamper-evident ledger rows — visit one to verify. removal handled under our terms.
          </p>
        </div>
      </main>
    </>
  );
}
