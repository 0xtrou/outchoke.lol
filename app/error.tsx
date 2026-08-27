"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw, ReceiptText, Skull } from "lucide-react";

type ErrorPageProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

type ReceiptRow = {
  label: string;
  value: string;
};

const rows = (digest?: string): ReceiptRow[] => [
  { label: "item", value: "runtime hiccup" },
  { label: "pumped", value: "$0.00" },
  { label: "verdict", value: "house hiccuped" },
  ...(digest ? [{ label: "digest", value: digest }] : []),
];

function ReceiptLine({ label, value }: ReceiptRow) {
  return (
    <div className="flex items-end gap-3 py-2 text-sm">
      <span className="shrink-0 text-[0.68rem] font-black uppercase tracking-[0.32em] text-muted-foreground">
        {label}
      </span>
      <span aria-hidden className="mb-[0.35em] min-w-0 flex-1 border-b border-dotted border-border/80" />
      <span className="shrink-0 text-right font-semibold text-foreground">{value}</span>
    </div>
  );
}

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="page-shell">
      <div className="content-read relative flex min-h-[100dvh] flex-col items-center justify-center py-10">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <div
            className="absolute left-1/2 top-[-10rem] h-[22rem] w-[22rem] -translate-x-1/2 rounded-full opacity-60 blur-3xl"
            style={{
              background:
                "radial-gradient(circle, color-mix(in oklab, var(--destructive) 14%, transparent) 0%, transparent 72%)",
            }}
          />
          <div
            className="absolute inset-0 opacity-35"
            style={{
              backgroundImage:
                "linear-gradient(color-mix(in oklab, var(--border) 42%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in oklab, var(--border) 42%, transparent) 1px, transparent 1px)",
              backgroundSize: "72px 72px",
              maskImage: "linear-gradient(to bottom, black 0%, black 62%, transparent 100%)",
            }}
          />
        </div>

        <div className="w-full max-w-[28rem] animate-in fade-in slide-in-from-bottom-6 duration-700">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border-2 border-border bg-card px-4 py-2 text-[0.65rem] font-black uppercase tracking-[0.35em] text-muted-foreground">
            <Skull aria-hidden className="size-3.5 text-destructive" />
            <span>outchoke.lol</span>
          </div>

          <h1 className="sr-only">500 runtime error</h1>

          <div className="mt-8 text-center">
            <div className="select-none text-[clamp(5.5rem,18vw,10.5rem)] font-black leading-none tracking-[-0.12em] text-transparent bg-clip-text bg-[linear-gradient(180deg,var(--destructive),var(--hot))] text-glow tabular-nums motion-safe:animate-[floaty_7s_ease-in-out_infinite]">
              500
            </div>
            <p className="mt-4 text-sm font-medium text-muted-foreground sm:text-base">
              the house hiccuped. try again and keep rolling.
            </p>
          </div>

          <section className="mt-8 overflow-hidden rounded-[var(--radius)] border-2 border-dashed border-border bg-card px-4 py-4">
            <div className="flex items-center justify-between gap-3 border-b border-dashed border-border/70 pb-3">
              <div className="flex items-center gap-2 text-[0.65rem] font-black uppercase tracking-[0.32em] text-muted-foreground">
                <ReceiptText aria-hidden className="size-4 text-destructive" />
                <span>receipt #err-500</span>
              </div>
              <span className="shrink-0 rounded-full border-2 border-border bg-destructive px-3 py-1 text-[0.65rem] font-black uppercase tracking-[0.24em] text-destructive-foreground">
                runtime
              </span>
            </div>

            <div className="mt-1">
              {rows(error.digest).map((row) => (
                <ReceiptLine key={row.label} {...row} />
              ))}
            </div>
          </section>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={reset}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-border bg-primary px-5 py-3 text-sm font-black text-primary-foreground transition-transform duration-200 hover:-translate-y-0.5 hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <RefreshCw aria-hidden className="size-4" />
              retry
            </button>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-border bg-background px-5 py-3 text-sm font-black text-foreground transition-colors duration-200 hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <ArrowLeft aria-hidden className="size-4" />
              back to the feed
            </Link>
            <Link
              href="/u"
              className="inline-flex min-h-11 items-center rounded-full border-2 border-border bg-background px-5 py-3 text-sm font-black text-foreground transition-colors duration-200 hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              peek the ranks
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
