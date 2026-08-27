import type { Metadata } from "next";
import Link from "next/link";
import { StageChrome } from "@/components/StageChrome";
import { TierGlyph } from "@/components/IconGlyph";
import { notFound } from "next/navigation";
import { store } from "@/lib/store";
import { SITE_URL } from "@/lib/site";
import { TimeStamp } from "@/lib/time";
import { receiptHref } from "@/lib/receipts";
import type { TierKey } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ key: string }>;
}): Promise<Metadata> {
  const { key } = await params;
  const page = await store.donorPage(key).catch(() => null);
  const d = page?.donor;
  const total = d ? `$${(d.totalCents / 100).toLocaleString("en-US")}` : "pumper";
  return {
    title: `${d?.who || "pumper"} — ${total} pumped on OUTCHOKE.LOL`,
    description: `pumper page: ${total} across ${page?.donations.length ?? 0} pumps. anon by default, receipts forever.`,
    robots: { index: false },
  };
}

export default async function DonorPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!/^[a-f0-9]{8,64}$/i.test(key)) notFound();

  const page = await store.donorPage(key).catch(() => null);
  if (!page?.donor) notFound();

  const { donor, donations } = page;
  // one resolved label: latest opted-in @handle, else the stable anon# tag
  const name = donor.who;

  return (
    <>
      <StageChrome />
      <main className="page-shell">
      <div className="content-wide pb-8 pt-24">
      <div className="rounded-3xl border border-border/60 bg-background/40 p-6 text-center">
        <div className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
          pumper page
        </div>
        <h1 className="mt-2 break-all text-3xl font-black uppercase tracking-tighter">{name}</h1>
        <p className="mt-3 text-4xl font-black tabular-nums text-primary">
          ${(donor.totalCents / 100).toLocaleString("en-US")}{" "}
          <span className="text-base font-bold text-muted-foreground">pumped</span>
        </p>
        <p className="mt-1 text-sm font-bold text-muted-foreground">
          {donor.votes} pumps · last tier {donor.lastTier.toUpperCase()} · last seen{" "}
          <TimeStamp ts={donor.lastTs} kind="full" />
        </p>
      </div>

      <h2 className="mt-8 text-xs font-black uppercase tracking-widest text-muted-foreground">
        products pumped ({donations.length})
      </h2>
      <div className="mt-2 overflow-hidden rounded-2xl border border-border/60">
        <table className="w-full text-left text-sm">
          <tbody>
            {donations.map((d, i) => {
              const receipt = receiptHref("vote", d.rid);
              return (
                <tr key={d.rid ?? `${d.projectId}-${d.ts}-${i}`} className="border-b border-border/40 last:border-0">
                  <td className="px-3 py-2.5"><TierGlyph tier={(d.tier as TierKey) || "spice"} aria-hidden className="size-4" /></td>
                  <td className="px-3 py-2.5 font-bold">
                    <Link href={`/p/${d.projectId}`} className="hover:text-primary">
                      {d.projectId}
                    </Link>
                  </td>
                  <td className="px-3 py-2.5 uppercase text-muted-foreground">{d.tier}</td>
                  <td className="hidden whitespace-nowrap px-3 py-2.5 text-right text-xs text-muted-foreground sm:table-cell">
                    {receipt ? (
                      <Link href={receipt} className="underline-offset-2 hover:text-primary hover:underline">
                        <TimeStamp ts={d.ts} kind="both" />
                      </Link>
                    ) : (
                      <TimeStamp ts={d.ts} kind="both" />
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right font-black tabular-nums text-primary">
                    ${(d.amountCents / 100).toLocaleString("en-US")}
                  </td>
                </tr>
              );
            })}
            {!donations.length && (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-muted-foreground">
                  nothing here yet
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="mt-6 text-center text-xs text-muted-foreground">
        identity shows as ur @handle or a stable anon# tag — every receipt u minted rides here,
        public and anon alike. emails are never stored or shown.
      </p>
    </div>
      </main>
    </>
  );
}
