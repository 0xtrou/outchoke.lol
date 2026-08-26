"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Armchair, ChevronLeft, ChevronRight, Handshake } from "lucide-react";
import { CountUp } from "@/components/CountUp";
import { RankBadge } from "@/components/RankBadge";
import { TierGlyph } from "@/components/IconGlyph";
import { cn } from "@/lib/utils";
import type { TierKey } from "@/lib/types";

export interface PumperRow {
  rank: number;
  donor_key: string;
  display: string;
  handle: string;
  total_cents: number;
  votes: number;
  last_tier: string;
  last_ts: number;
}

/** Same zone system as the project ranks — a hand is a hand. */
function zoneLabel(rank: number, total: number): string {
  if (rank === 1) return "the final boss";
  if (rank === 2) return "forever second";
  if (rank === 3) return "bronze curve";
  if (rank <= 8) return "mid curve";
  if (rank === total) return "last spot";
  return "ngmi zone";
}

function avatarLetter(d: PumperRow): string {
  const base = (d.handle || d.display || "?").trim();
  return base.charAt(0).toUpperCase();
}

const PER_PAGE = 8;

function usePerPage(): number {
  const [n, setN] = useState(PER_PAGE);
  useEffect(() => {
    const calc = () => {
      const h = window.innerHeight;
      setN(h >= 1200 ? 14 : h >= 1000 ? 10 : h >= 800 ? 8 : PER_PAGE);
    };
    calc();
    window.addEventListener("resize", calc);
    return () => window.removeEventListener("resize", calc);
  }, []);
  return n;
}

const PumperCard = memo(function PumperCard({
  d,
  leaderCents,
  total,
}: {
  d: PumperRow;
  leaderCents: number;
  total: number;
}) {
  const pct = Math.max(3, Math.round((d.total_cents / Math.max(leaderCents, 1)) * 100));
  const gap = (leaderCents - d.total_cents) / 100;
  return (
    <li className="relative shrink-0 overflow-hidden rounded-xl border bg-card/70 backdrop-blur-sm transition-colors hover:border-muted-foreground/40">
      <div
        className="absolute inset-y-0 left-0 bg-primary/10 transition-[width] duration-700 ease-out"
        style={{ width: `${pct}%` }}
        aria-hidden
      />
      <div className="relative flex items-center gap-2.5 p-2.5 sm:p-3">
        <div className="min-w-0 flex-1">
          <Link
            href={`/u/${d.donor_key}`}
            className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1"
            aria-label={`${d.handle || d.display} pumper page`}
          >
            <RankBadge rank={d.rank} />
            <span
              className="flex size-5 shrink-0 items-center justify-center rounded-full border border-border/60 bg-muted/50 text-[9px] font-black uppercase"
              aria-hidden
            >
              {avatarLetter(d)}
            </span>
            <span className="truncate text-[13px] font-black uppercase tracking-tight hover:text-primary">
              {d.handle || d.display}
            </span>
          </Link>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[9px] font-bold text-muted-foreground">
            <span className="truncate">{d.display}</span>
            <span className="rounded-full border border-border/60 px-1.5 py-px">
              {zoneLabel(d.rank, total)}
            </span>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-sm font-black tabular-nums text-primary">
            <CountUp value={d.total_cents / 100} format={(n) => `$${n.toLocaleString("en-US")}`} />
          </div>
          <div className="flex items-center justify-end gap-1 text-[9px] font-bold tabular-nums text-muted-foreground">
            <TierGlyph tier={(d.last_tier as TierKey) || "spice"} aria-hidden className="size-3" />
            {d.votes} {d.votes === 1 ? "pump" : "pumps"}
            {gap > 0 && ` · -$${gap.toLocaleString("en-US", { maximumFractionDigits: 0 })}`}
          </div>
        </div>
      </div>
    </li>
  );
});

/** Top-3 podium, human edition: initial coins instead of logos. */
function Podium({ donors }: { donors: PumperRow[] }) {
  const [first, second, third] = donors;
  if (!first) return null;
  const cols: Array<{ d?: PumperRow; height: string; label: string }> = [
    { d: second, height: "h-12 sm:h-16", label: "2" },
    { d: first, height: "h-16 sm:h-24", label: "1" },
    { d: third, height: "h-10 sm:h-14", label: "3" },
  ];
  return (
    <div className="mb-2 flex shrink-0 items-end justify-center gap-2">
      {cols.map(({ d, height, label }, i) =>
        d ? (
          <Link
            key={d.donor_key}
            href={`/u/${d.donor_key}`}
            className="group flex w-1/3 max-w-36 flex-col items-center"
            aria-label={`pumper ${d.handle || d.display}`}
          >
            <RankBadge rank={Number(label)} />
            <span
              className={cn(
                "mb-0.5 flex items-center justify-center rounded-full border-2 border-primary/50 bg-primary/10 font-black uppercase",
                label === "1" ? "size-11 text-lg sm:size-14 sm:text-xl" : "size-9 text-sm",
              )}
              aria-hidden
            >
              {avatarLetter(d)}
            </span>
            <span className="mb-0.5 max-w-full truncate text-[11px] font-black uppercase tracking-tight">
              {d.handle || d.display}
            </span>
            <span className="mb-1 text-[11px] font-black tabular-nums text-primary">
              <CountUp value={d.total_cents / 100} format={(n) => `$${n.toLocaleString("en-US")}`} />
            </span>
            <div
              className={cn(
                "flex w-full items-start justify-center rounded-t-xl border-x-2 border-t-2 pt-0.5 text-[9px] font-black text-muted-foreground",
                height,
                label === "1" ? "border-primary/70 bg-primary/15" : "border-border bg-muted/40"
              )}
            >
              #{label}
            </div>
          </Link>
        ) : (
          <div key={`empty-${i}`} className="w-1/3 max-w-36" />
        )
      )}
    </div>
  );
}

/**
 * THE PUMPER RANKS — same bones as the project leaderboard: viewport-fit
 * panel (page never scrolls), podium up top, stat strip, paginated rows
 * where only the list scrolls. Meme tone, zero finance-speak.
 */
export function PumperRanks({ donors }: { donors: PumperRow[] }) {
  const [page, setPage] = useState(0);
  const perPage = usePerPage();
  const rest = useMemo(() => donors.slice(3), [donors]);
  const pages = Math.max(1, Math.ceil(rest.length / perPage));
  const safePage = Math.min(page, pages - 1);
  const pageRows = useMemo(
    () => rest.slice(safePage * perPage, safePage * perPage + perPage),
    [rest, safePage, perPage]
  );
  const leaderCents = donors[0]?.total_cents ?? 0;
  const totalUsd = donors.reduce((a, d) => a + d.total_cents, 0) / 100;
  const totalPumps = donors.reduce((a, d) => a + d.votes, 0);

  const go = useCallback((dir: -1 | 1) => setPage((p) => Math.min(pages - 1, Math.max(0, p + dir))), [pages]);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <h2 className="flex shrink-0 items-center justify-center gap-2 text-center text-3xl font-black uppercase tracking-tighter sm:text-4xl">
        <Handshake aria-hidden className="size-7" /> pumper ranks
      </h2>
      <p className="mb-2 shrink-0 text-center text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
        {donors.length} certified hands · {totalPumps.toLocaleString("en-US")} pumps · emails always
        truncated, never doxxed
      </p>

      {!donors.length ? (
        <div className="flex min-h-40 flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-border/60 p-6 text-center">
          <Armchair aria-hidden className="size-8" />
          <p className="text-sm font-black uppercase tracking-tight">podium&apos;s collecting dust</p>
          <p className="text-xs font-bold text-muted-foreground">be the first legend with hands</p>
        </div>
      ) : (
        <>
          <Podium donors={donors} />

          {/* stat strip — pumper edition of the outchoke index */}
          <div className="mb-2 shrink-0 rounded-2xl border border-primary/30 bg-primary/5 px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                <Handshake aria-hidden className="size-3.5" /> pumper index — the hands behind the wave
              </span>
              <span className="text-[10px] font-black tabular-nums text-primary">
                ${totalUsd.toLocaleString("en-US", { maximumFractionDigits: 2 })}
              </span>
            </div>
            <span className="mt-0.5 block text-[9px] font-bold tabular-nums text-muted-foreground">
              {donors.length.toLocaleString("en-US")} certified hands ·{" "}
              {totalPumps.toLocaleString("en-US")} pumps moved
            </span>
          </div>

          {pageRows.length > 0 && (
            <>
              <ul className="no-scrollbar min-h-0 flex-1 space-y-2 overflow-y-auto py-1">
                {pageRows.map((d) => (
                  <PumperCard key={d.donor_key} d={d} leaderCents={leaderCents} total={donors.length} />
                ))}
              </ul>

              {pages > 1 && (
                <div className="mt-2 flex shrink-0 items-center justify-center gap-1.5 pb-1">
                  <button
                    onClick={() => go(-1)}
                    disabled={safePage === 0}
                    className="glass rounded-full border p-1.5 disabled:opacity-30"
                    aria-label="previous pumpers"
                  >
                    <ChevronLeft className="size-4" />
                  </button>
                  <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground tabular-nums">
                    {safePage + 1} / {pages}
                  </span>
                  <button
                    onClick={() => go(1)}
                    disabled={safePage >= pages - 1}
                    className="glass rounded-full border p-1.5 disabled:opacity-30"
                    aria-label="next pumpers"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}

      <p className="shrink-0 pb-1 pt-2 text-center text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
        want your handle up here?{" "}
        <Link href="/" className="font-black text-primary underline">
          prove you have hands
        </Link>
      </p>
    </div>
  );
}
