import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StageChrome } from "@/components/StageChrome";
import { store } from "@/lib/store";
import type { TierKey } from "@/lib/types";
import { TierGlyph } from "@/components/IconGlyph";
import { Hand, Handshake, Sparkles, Star, Trophy, UserRound, Zap } from "lucide-react";
import { fmtInt, toPower } from "@/lib/power";
import { SITE_URL } from "@/lib/site";
import { TimeStamp } from "@/lib/time";
import { xAvatarSrc } from "@/lib/validate";
import { anonProfileHref } from "@/lib/anon";

export const revalidate = 300;

function verb(kind: string): string {
  if (kind === "choke") return "choked";
  if (kind === "submit") return "listed";
  return "pumped";
}

/** Filled-vs-hollow star row for a receipt's user rating (1-5). */
function StarsRow({ value }: { value: number }) {
  return (
    <span className="flex items-center gap-0.5" role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          aria-hidden
          className={`size-3.5 ${i <= value ? "fill-primary text-primary" : "text-muted-foreground/40"}`}
        />
      ))}
    </span>
  );
}

// flat URL shape: /receipts/:rid — kind resolved server-side off the ledger.
type Params = Promise<{ rid: string }>;

async function loadReceipt(params: Params) {
  const { rid } = await params;
  if (!/^\d{1,12}$/.test(rid)) return null;
  const num = Number(rid);
  if (num < 1) return null;
  return store.receiptPublicById(num).catch(() => null);
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const r = await loadReceipt(params);
  if (!r) return { title: "receipt not found — OUTCHOKE.LOL", robots: { index: false } };

  const who = r.twHandle ? `@${r.twHandle}` : r.who || "anon";
  const title =
    r.kind === "vote"
      ? `${who} ${verb(r.kind)} on ${r.projectId} · receipt #${r.rid}`
      : `${who} ${verb(r.kind)} ${r.projectId} · receipt #${r.rid}`;
  const description = r.msg
    ? `"${r.msg}" — ${title}`
    : `tamper-evident proof-of-pump receipt. ${title}`;

  const canonical = `${SITE_URL}/receipts/${r.rid}`;

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "article",
      url: canonical,
      title,
      description,
      siteName: "OUTCHOKE.LOL",
      images: [{ url: `/receipts/${r.rid}/opengraph-image` }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [`/receipts/${r.rid}/opengraph-image`],
    },
  };
}

export default async function ReceiptPage({ params }: { params: Params }) {
  const r = await loadReceipt(params);
  if (!r) notFound();

  const publicKind = r.kind === "vote" ? "pump" : r.kind;
  // ready-to-render label straight off receipt_public — @handle only when
  // opted in, else the stable anon# tag / legacy nickname, else "anon"
  const who = r.twHandle ? `@${r.twHandle}` : r.who || "anon";
  const isPublicHandle = Boolean(r.twHandle);
  // anonymous actors keep their pseudonymous anchor — the tag IS the profile
  const anonHref = r.uid ? anonProfileHref(r.uid) : null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        name: `receipt #${r.rid}`,
        isPartOf: { "@type": "WebSite", name: "OUTCHOKE.LOL", url: SITE_URL },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "OUTCHOKE.LOL", item: SITE_URL },
          {
            "@type": "ListItem",
            position: 2,
            name: r.projectId,
            item: `${SITE_URL}/product/${r.projectId}/details`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: `receipt #${r.rid}`,
            item: `${SITE_URL}/receipts/${r.rid}`,
          },
        ],
      },
    ],
  };

  return (
    <>
      <StageChrome />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <main className="page-shell">
        <div className="content-wide pb-10 pt-24">
          <nav aria-label="breadcrumb" className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">
            <Link href="/" className="hover:text-foreground">outchoke</Link>
            {" / "}
            <Link href={`/product/${r.projectId}/details`} className="hover:text-foreground">{r.projectId}</Link>
            {" / "}
            <span className="text-foreground">receipt #{r.rid}</span>
          </nav>

          <article className="mt-4 overflow-hidden rounded-3xl border-2 border-border bg-background/60">
            <header className="flex items-center gap-3 border-b border-border/60 px-6 py-5">
              {(() => {
                const face = r.twAvatar || r.avatar;
                if (face) {
                  return (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={xAvatarSrc(face)}
                      alt=""
                      className="size-8 shrink-0 rounded-full border border-border/60"
                    />
                  );
                }
                return r.kind === "vote" ? (
                  <TierGlyph tier={(r.tier as TierKey) || "spice"} aria-hidden className="size-8 shrink-0 text-primary" />
                ) : r.kind === "submit" ? (
                  <Sparkles aria-hidden className="size-8 shrink-0 text-primary" />
                ) : (
                  <Hand aria-hidden className="size-8 shrink-0 text-hot" />
                );
              })()}
              <div className="min-w-0">
                <h1 className="truncate text-xl font-black uppercase tracking-tighter sm:text-2xl">
                  {isPublicHandle && who ? (
                    <a
                      href={`https://x.com/${r.twHandle}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-primary"
                    >
                      @{r.twHandle}
                    </a>
                  ) : anonHref ? (
                    <Link href={anonHref} title="anon profile" className="underline-offset-4 hover:text-primary hover:underline">
                      {who}
                    </Link>
                  ) : (
                    who
                  )}{" "}
                  {verb(r.kind)} it
                </h1>
                <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">
                  receipt #{r.rid} · <TimeStamp ts={r.ts} kind="both" />
                </p>
              </div>
              <div className="ml-auto shrink-0 text-right">
                {r.kind === "vote" && (
                  <>
                    <div className="text-2xl font-black tabular-nums text-primary sm:text-3xl">
                      {fmtInt(toPower(r.amountCents))}
                    </div>
                    <div className="flex items-center justify-end gap-1 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                      <Zap aria-hidden className="size-3" /> power · {r.tier || "spice"} size
                    </div>
                  </>
                )}
              </div>
            </header>

            {r.msg ? (
              <blockquote className="border-b border-border/60 px-6 py-6">
                <p className="break-words text-lg font-bold leading-snug sm:text-xl">“{r.msg}”</p>
                <footer className="mt-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  — the quote that hit the ledger
                </footer>
              </blockquote>
            ) : (
              <p className="border-b border-border/60 px-6 py-4 text-xs font-bold text-muted-foreground">
                no quote attached — this receipt predates the quote era.
              </p>
            )}

            <dl className="grid grid-cols-2 gap-px bg-border/40 sm:grid-cols-4">
              {(() => {
                const cells: [string, React.ReactNode][] = [
                  ["action", publicKind],
                  ...(r.kind === "vote"
                    ? ([
                        ["power", `${fmtInt(toPower(r.amountCents))} power`],
                        ["size", r.tier ? `${r.tier} size` : "—"],
                      ] as [string, string][])
                    : ([["target", r.projectId]] as [string, string][])),
                  ["when", new Date(r.ts).toISOString().slice(0, 16).replace("T", " ") + " UTC"],
                  // real user rating only — unrated receipts get no rating cell
                  ...(r.rating >= 1 && r.rating <= 5
                    ? ([["rating", <StarsRow key="stars" value={r.rating} />]] as [string, React.ReactNode][])
                    : []),
                ];
                // pad to a multiple of 4 (also even) so unfilled trailing
                // slots paint cell-background instead of separator color
                const pad = (4 - (cells.length % 4)) % 4;
                const fillers = Array.from({ length: pad }, (_, i) => (
                  <div key={`pad-${i}`} className="bg-background" aria-hidden />
                ));
                return (
                  <>
                    {cells.map(([k, v]) => (
                      <div key={k} className="bg-background px-4 py-3">
                        <dt className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">{k}</dt>
                        <dd className={`mt-0.5 text-sm font-black uppercase ${k === "rating" ? "" : "truncate"}`}>{v}</dd>
                      </div>
                    ))}
                    {fillers}
                  </>
                );
              })()}
            </dl>
          </article>

          {/* THE backlink — every receipt page funnels authority to the product page */}
          <section className="mt-6 rounded-3xl border-2 border-primary/40 bg-primary/5 p-6 text-center">
            <p className="text-[10px] font-black uppercase tracking-[0.28em] text-muted-foreground">
              this move happened live on
            </p>
            <Link
              href={`/product/${r.projectId}/details`}
              className="mt-1 inline-block text-2xl font-black uppercase tracking-tighter text-primary underline-offset-4 hover:underline sm:text-3xl"
            >
              {r.projectId} →
            </Link>
            <p className="mx-auto mt-2 max-w-md text-xs font-bold text-muted-foreground">
              full chart, rank history and every pump+choke receipt for this project.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Link
                href="/ranks"
                className="rounded-full border border-border px-4 py-1.5 text-[11px] font-black uppercase tracking-widest hover:border-primary hover:text-primary"
              >
                <Trophy aria-hidden className="inline size-3.5 align-[-2px]" /> the ranks
              </Link>
              <Link
                href="/u"
                className="rounded-full border border-border px-4 py-1.5 text-[11px] font-black uppercase tracking-widest hover:border-primary hover:text-primary"
              >
                <Handshake aria-hidden className="inline size-3.5 align-[-2px]" /> pumper ranks
              </Link>
              {(r.dkey || anonHref) && (
                <Link
                  href={r.dkey ? `/u/${r.dkey}` : anonHref!}
                  className="rounded-full border border-border px-4 py-1.5 text-[11px] font-black uppercase tracking-widest hover:border-primary hover:text-primary"
                >
                  <UserRound aria-hidden className="inline size-3.5 align-[-2px]" /> pumper page
                </Link>
              )}
            </div>
          </section>

          <p className="mt-6 text-center text-[10px] leading-relaxed text-muted-foreground">
            receipts are append-only ledger entries — power amounts verified against the ledger, chokes proven via captcha.
            every quote is a line from our lore deck, never a typed note. pump = a final entry on the board.{" "}
            <a href="/terms" className="underline hover:text-foreground">terms</a>
          </p>
          <p className="mt-2 text-center text-[10px] leading-relaxed text-muted-foreground">
            spot a bad receipt? reports go to @_trou3 on x — we act on unlawful stuff fast.
          </p>
        </div>
      </main>
    </>
  );
}
