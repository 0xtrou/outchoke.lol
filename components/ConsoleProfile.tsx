"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BASE_PATH } from "@/lib/base-path";
import Link from "next/link";
import {
  ArrowDownToLine,
  ChevronLeft,
  ChevronRight,
  FileText,
  Search,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DailyClaimButton } from "@/components/DailyClaim";
import { useSession } from "@/components/SessionProvider";
import { TimeStamp } from "@/lib/time";
import { fmtInt } from "@/lib/power";
import { buzz, blip } from "@/lib/sfx";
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

const PER_PAGE = 10;

/**
 * The console — account control room: today's free POWER claim, the balance,
 * and every credit with full-text search, pagination, per-row printable records.
 */
export function ConsoleProfile({
  initialRows,
  initialTotal,
  initialPower,
}: {
  initialRows: LedgerRowView[];
  initialTotal: number;
  initialPower: number;
}) {
  const { user, wallet } = useSession();
  const [rows, setRows] = useState(initialRows);
  const [total, setTotal] = useState(initialTotal);
  const power = wallet?.power ?? initialPower;

  const [qLive, setQLive] = useState("");
  const [page, setPage] = useState(1);
  const [loadingList, setLoadingList] = useState(false);
  const firstRender = useRef(true);

  // ── server query (search + page) ─────────────────────────────────────────
  const load = useCallback(
    async (opts: { page: number; q: string }) => {
      setLoadingList(true);
      try {
        const params = new URLSearchParams({ page: String(opts.page), per: String(PER_PAGE) });
        if (opts.q) params.set("q", opts.q);
        const res = await fetch(`${BASE_PATH}/api/power/ledger?${params}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { rows: LedgerRowView[]; total: number };
        setRows(data.rows);
        setTotal(data.total);
      } finally {
        setLoadingList(false);
      }
    },
    []
  );

  // debounced search + immediate page changes
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const t = setTimeout(() => {
      void load({ page, q: qLive.trim() });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, qLive]);

  const onClaimed = () => {
    blip();
    buzz(20);
    // surface the new grant row without waiting for a manual filter poke
    void load({ page: 1, q: qLive.trim() });
  };

  const pages = Math.max(1, Math.ceil(total / PER_PAGE));

  return (
    <div className="space-y-5">
      {/* ── hero ── */}
      <div className="glass relative overflow-hidden rounded-3xl border border-white/10 p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-primary/10 blur-3xl" aria-hidden />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.28em] text-muted-foreground">
              <Zap className="size-3.5 shrink-0 text-primary" aria-hidden /> available balance
            </p>
            <p className="text-glow mt-2 text-5xl font-black tabular-nums tracking-tighter text-primary sm:text-6xl">
              {fmtInt(power)}
            </p>
            <p className="mt-1 text-xs font-bold uppercase tracking-widest text-muted-foreground">
              applicable to any project on the board · topped up free every day
            </p>
          </div>
        </div>

        {user?.handle && (
          <p className="mt-4 text-xs font-bold text-muted-foreground">
            Signed in as <span className="text-foreground">{user.email}</span> (public handle{" "}
            <span className="text-foreground">@{user.handle}</span>) — the records below are limited to this account.
          </p>
        )}
      </div>

      {/* ── free daily claim ── */}
      <DailyClaimButton variant="card" onClaimed={onClaimed} />

      {/* ── ledger ── */}
      <div className="glass overflow-hidden rounded-3xl border border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5 sm:px-6">
          <p className="text-[10px] font-black uppercase tracking-[0.28em] text-muted-foreground">
            Credit history
          </p>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={qLive}
              onChange={(e) => {
                setQLive(e.target.value);
                setPage(1);
              }}
              placeholder="Search credits…"
              className="h-9 w-48 pl-8 text-xs sm:w-60"
              autoComplete="off"
            />
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm font-bold text-muted-foreground">
              {qLive
                ? "No credits match that search."
                : "No credits recorded yet. Claim today's free POWER above to begin."}
            </p>
          </div>
        ) : (
          <ul
            data-testid="ledger"
            className={cn("divide-y divide-white/5 transition-opacity", loadingList && "opacity-50")}
          >
            {rows.map((r) => (
              <li key={`${r.kind}-${r.rid}`} className="flex items-center gap-4 px-5 py-3.5 sm:px-6">
                <span
                  className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary"
                  aria-hidden
                >
                  <ArrowDownToLine className="size-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-bold">
                    Daily POWER claim
                  </span>
                  <span className="block text-[11px] font-semibold text-muted-foreground">
                    <TimeStamp ts={r.ts} />
                    {r.msg ? <span className="ml-2 italic">“{r.msg.length > 42 ? `${r.msg.slice(0, 41)}…` : r.msg}”</span> : null}
                    {" · "}
                    <Link
                      href={`/console/receipt/${r.rid}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 underline decoration-dotted hover:text-foreground"
                    >
                      receipt <FileText className="size-2.5" aria-hidden />
                    </Link>
                  </span>
                </span>
                <span className="shrink-0 text-base font-black tabular-nums text-primary">
                  +{fmtInt(r.power)}
                </span>
              </li>
            ))}
          </ul>
        )}

        {pages > 1 && (
          <div className="flex items-center justify-between border-t border-white/10 px-4 py-2.5 sm:px-5">
            <Button
              variant="ghost"
              size="sm"
              disabled={page <= 1 || loadingList}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-full font-black uppercase tracking-widest"
            >
              <ChevronLeft className="size-4" aria-hidden /> prev
            </Button>
            <span className="text-[11px] font-black tabular-nums uppercase tracking-widest text-muted-foreground">
              page {page} / {fmtInt(pages)} · {fmtInt(total)} rows
            </span>
            <Button
              variant="ghost"
              size="sm"
              disabled={page >= pages || loadingList}
              onClick={() => setPage((p) => Math.min(pages, p + 1))}
              className="rounded-full font-black uppercase tracking-widest"
            >
              next <ChevronRight className="size-4" aria-hidden />
            </Button>
          </div>
        )}
      </div>

      <p className="px-1 text-center text-[10px] leading-relaxed text-muted-foreground">
        POWER is a free, closed-loop site credit: no cash value, non-transferable, can&apos;t be bought or sold. Daily claims don&apos;t carry over.
      </p>
    </div>
  );
}
