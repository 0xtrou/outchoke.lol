import type { Metadata } from "next";
import { StageChrome } from "@/components/StageChrome";
import { notFound } from "next/navigation";
import { store } from "@/lib/store";
import { SITE_URL } from "@/lib/site";
import { fmtInt, toPower } from "@/lib/power";
import { TimeStamp } from "@/lib/time";
import { UserReceiptHistory } from "@/components/UserReceiptHistory";
import { ANON_ALIAS_RE, HANDLE_KEY_RE } from "@/lib/anon";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ key: string }>;
}): Promise<Metadata> {
  const { key } = await params;
  const page = await store.donorPage(key).catch(() => null);
  const d = page?.donor;
  const total = d ? `${fmtInt(toPower(d.totalCents))} power` : "pumper";
  return {
    title: `${d?.who || "pumper"} — ${total} pumped on OUTCHOKE.LOL`,
    description: `pumper page: ${total} across ${page?.donations.length ?? 0} pumps. anon by default, receipts forever.`,
    robots: { index: false },
  };
}

export default async function DonorPage({ params }: { params: Promise<{ key: string }> }) {
  const { key: rawKey } = await params;
  // anon# tags arrive percent-encoded (%23) in the path segment
  const key = (() => {
    try {
      return decodeURIComponent(rawKey);
    } catch {
      return rawKey;
    }
  })();
  // three namespaces: legacy hex dkey · anon#tag · opted-in @handle
  if (!/^[a-f0-9]{8,64}$/i.test(key) && !ANON_ALIAS_RE.test(key) && !HANDLE_KEY_RE.test(key)) notFound();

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
          {fmtInt(toPower(donor.totalCents))}{" "}
          <span className="text-base font-bold text-muted-foreground">power pumped</span>
        </p>
        <p className="mt-1 text-sm font-bold text-muted-foreground">
          {donor.votes} pumps · top size {donor.lastTier.toUpperCase()} · last seen{" "}
          <TimeStamp ts={donor.lastTs} kind="full" />
        </p>
      </div>

      <h2 className="mt-8 text-xs font-black uppercase tracking-widest text-muted-foreground">
        receipt history ({donations.length} pumped)
      </h2>
      <div className="mt-2 flex h-[520px] min-h-0 flex-col">
        <UserReceiptHistory donorKey={key} />
      </div>

      <p className="mt-6 text-center text-xs text-muted-foreground">
        identity shows as your @handle or a stable anon# tag — every pump you minted rides here,
        public and anon alike. emails are never stored or shown.
      </p>
    </div>
      </main>
    </>
  );
}
