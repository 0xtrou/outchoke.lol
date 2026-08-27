"use client";

import { useCallback, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Download, ExternalLink, Loader2, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSession } from "@/components/SessionProvider";
import { receiptHref, TimeStamp } from "@/lib/time";
import { SIGNUP_CLAIM_POWER, fmtInt } from "@/lib/power";
import { cn } from "@/lib/utils";

export interface LedgerRowView {
  rid: number;
  kind: string;
  projectId: string;
  ts: number;
  power: number; // display units
  flow: "in" | "out";
  label: string;
  msg: string;
}

/**
 * Ur wallet — total power, the welcome claim, and the full own-ledger:
 * every top-up, grant and pump this account ever made, with receipt links
 * on spends and a downloadable PDF statement.
 */
export function WalletProfile({
  initialRows,
  total,
  initialPower,
  initialClaimed,
}: {
  initialRows: LedgerRowView[];
  total: number;
  initialPower: number;
  initialClaimed: boolean;
}) {
  const { user } = useSession();
  const [rows, setRows] = useState(initialRows);
  const [power, setPower] = useState(initialPower);
  const [claimed, setClaimed] = useState(initialClaimed);
  const [claiming, setClaiming] = useState(false);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);

  const claim = useCallback(async () => {
    if (claiming) return;
    setClaiming(true);
    try {
      const res = await fetch("/api/power/claim", { method: "POST" });
      const data = (await res.json()) as { ok?: boolean; alreadyClaimed?: boolean; power?: number };
      if (data.ok || data.alreadyClaimed) {
        setClaimed(true);
        if (typeof data.power === "number") setPower(data.power);
      }
    } catch {
      /* keep state */
    } finally {
      setClaiming(false);
    }
  }, [claiming]);

  const loadMore = useCallback(async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const next = page + 1;
      const res = await fetch(`/api/power/ledger?page=${next}&per=25`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        rows: { rid: number; kind: string; projectId: string; ts: number; power: number; flow: "in" | "out"; label: string; msg?: string }[];
        total: number;
      };
      setRows((prev) => [...prev, ...data.rows.map((r) => ({ ...r, msg: r.msg ?? "" }))]);
      setPage(next);
    } finally {
      setLoadingMore(false);
    }
  }, [page, loadingMore]);

  return (
    <div className="space-y-4">
      {/* wallet hero */}
      <div className="glass relative overflow-hidden rounded-3xl border border-white/10 p-6 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.28em] text-muted-foreground">
              <Zap className="size-3.5 shrink-0 text-primary" aria-hidden /> ur power
            </p>
            <p className="text-glow mt-2 text-5xl font-black tabular-nums tracking-tighter text-primary sm:text-6xl">
              {fmtInt(power)}
            </p>
            <p className="mt-1 text-xs font-bold uppercase tracking-widest text-muted-foreground">
              spendable on any board · never expires
            </p>
          </div>
          <div className="flex flex-col items-stretch gap-2">
            {!claimed && (
              <Button
                onClick={claim}
                disabled={claiming}
                className="rounded-full bg-gradient-to-r from-primary to-hot px-6 font-black uppercase tracking-widest text-black"
              >
                {claiming ? <Loader2 className="size-4 animate-spin" /> : `claim free ${SIGNUP_CLAIM_POWER}`}
              </Button>
            )}
            <Button asChild variant="outline" size="sm" className="rounded-full font-black uppercase tracking-widest">
              <a href="/api/u/statement" download>
                <Download className="size-3.5" aria-hidden /> pdf statement
              </a>
            </Button>
          </div>
        </div>
        {user?.handle && (
          <p className="mt-4 text-xs font-bold text-muted-foreground">
            riding as <span className="text-foreground">@{user.handle}</span> — history below is ur account only.
          </p>
        )}
      </div>

      {/* ledger */}
      <div className="glass overflow-hidden rounded-3xl border border-white/10">
        <div className="border-b border-white/10 px-5 py-3">
          <p className="text-[10px] font-black uppercase tracking-[0.28em] text-muted-foreground">
            power ledger — credits &amp; spends
          </p>
        </div>
        {rows.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-sm font-bold text-muted-foreground">
              empty wallet, empty legend. grab ur free {SIGNUP_CLAIM_POWER} or top up and go make noise.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-white/5">
            {rows.map((r) => (
              <li key={`${r.kind}-${r.rid}`} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-full",
                    r.flow === "in" ? "bg-primary/15 text-primary" : "bg-hot/15 text-hot"
                  )}
                  aria-hidden
                >
                  {r.flow === "in" ? <ArrowDownToLine className="size-4" /> : <ArrowUpFromLine className="size-4" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">
                    {r.kind === "pack"
                      ? "power top-up"
                      : r.kind === "grant"
                        ? "welcome claim"
                        : `pumped ${r.projectId}`}
                    {r.msg ? <span className="ml-2 hidden font-normal italic text-muted-foreground max-sm:inline">“{r.msg}”</span> : null}
                  </span>
                  <span className="block text-[11px] font-semibold text-muted-foreground">
                    <TimeStamp ts={r.ts} />
                    {r.flow === "out" && r.rid ? (
                      <>
                        {" · "}
                        <a
                          href={receiptHref("vote", r.rid) ?? "#"}
                          className="inline-flex items-center gap-0.5 underline decoration-dotted hover:text-foreground"
                        >
                          receipt <ExternalLink className="size-2.5" aria-hidden />
                        </a>
                      </>
                    ) : null}
                  </span>
                </span>
                <span
                  className={cn(
                    "shrink-0 text-sm font-black tabular-nums",
                    r.flow === "in" ? "text-primary" : "text-hot"
                  )}
                >
                  {r.flow === "in" ? "+" : "-"}
                  {fmtInt(r.power)}
                </span>
              </li>
            ))}
          </ul>
        )}
        {rows.length < total && (
          <div className="border-t border-white/10 p-3 text-center">
            <Button variant="ghost" size="sm" onClick={loadMore} disabled={loadingMore} className="rounded-full font-black uppercase tracking-widest">
              {loadingMore ? <Loader2 className="size-4 animate-spin" /> : `load older (${fmtInt(total - rows.length)} left)`}
            </Button>
          </div>
        )}
      </div>

      <p className="px-1 text-center text-[10px] leading-relaxed text-muted-foreground">
        power is a site credit: non-refundable, non-transferable, no cash value. disputes void the remaining balance.
      </p>
    </div>
  );
}
