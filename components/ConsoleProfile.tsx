"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ChevronLeft,
  ChevronRight,
  Check,
  ExternalLink,
  FileText,
  Loader2,
  Search,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TierGlyph } from "@/components/IconGlyph";
import { useSession } from "@/components/SessionProvider";
import { receiptHref, TimeStamp } from "@/lib/time";
import { BANDS, SIGNUP_CLAIM_POWER, STORAGE_PER_POWER, fmtInt } from "@/lib/power";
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

type FlowFilter = "all" | "in" | "out";
const PER_PAGE = 15;

/**
 * The console — account control room: claim the welcome drop (premium offer
 * sheet), buy perk packs (polar hand-off), and audit every credit/spend with
 * flow filters, full-text search, pagination, per-row formal PDFs.
 */
export function ConsoleProfile({
  initialRows,
  initialTotal,
  initialPower,
  initialClaimed,
}: {
  initialRows: LedgerRowView[];
  initialTotal: number;
  initialPower: number;
  initialClaimed: boolean;
}) {
  const { user } = useSession();
  const [rows, setRows] = useState(initialRows);
  const [total, setTotal] = useState(initialTotal);
  const [power, setPower] = useState(initialPower);
  const [claimed, setClaimed] = useState(initialClaimed);
  const [claiming, setClaiming] = useState(false);

  const [flow, setFlow] = useState<FlowFilter>("all");
  const [qLive, setQLive] = useState("");
  const [page, setPage] = useState(1);
  const [loadingList, setLoadingList] = useState(false);
  const firstRender = useRef(true);
  const [buying, setBuying] = useState<string | null>(null);
  const [pendingPack, setPendingPack] = useState<string | null>(null);

  // ── server query (filters + search + page) ──────────────────────────────
  const load = useCallback(
    async (opts: { page: number; flow: FlowFilter; q: string }) => {
      setLoadingList(true);
      try {
        const params = new URLSearchParams({ page: String(opts.page), per: String(PER_PAGE), flow: opts.flow });
        if (opts.q) params.set("q", opts.q);
        const res = await fetch(`/api/power/ledger?${params}`, { cache: "no-store" });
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

  // debounced search + immediate filter/page changes
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const t = setTimeout(() => {
      void load({ page, flow, q: qLive.trim() });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, flow, qLive]);

  async function claim() {
    if (claiming) return;
    setClaiming(true);
    blip();
    buzz(20);
    try {
      const res = await fetch("/api/power/claim", { method: "POST" });
      const data = (await res.json()) as { ok?: boolean; alreadyClaimed?: boolean; power?: number };
      if (data.ok || data.alreadyClaimed) {
        setClaimed(true);
        if (typeof data.power === "number") setPower(data.power);
        toast.success(`Welcome credit activated — ${SIGNUP_CLAIM_POWER} POWER added.`);
        // surface the grant row without waiting for a manual filter poke
        await load({ page: 1, flow, q: qLive.trim() });
      }
    } catch {
      /* keep state */
    } finally {
      setClaiming(false);
    }
  }

  async function topup(bandKey: string) {
    if (buying) return;
    setBuying(bandKey);
    blip();
    buzz(20);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ band: bandKey }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error ?? "checkout failed");
      window.location.href = data.url;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "checkout failed. try again.");
      setBuying(null);
    }
  }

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
              applicable to any project on the board · non-expiring
            </p>
          </div>
        </div>

        {/* welcome-drop offer sheet */}
        {!claimed && (
          <div className="relative mt-6 overflow-hidden rounded-2xl border border-primary/40 bg-gradient-to-br from-primary/15 via-primary/5 to-transparent p-5 sm:p-6">
            <div className="pointer-events-none absolute -left-10 -top-10 size-40 rounded-full bg-hot/10 blur-3xl" aria-hidden />
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1.5 rounded-full border border-primary/50 bg-primary/10 px-3 py-1 text-[9px] font-black uppercase tracking-[0.22em] text-primary">
                  <Sparkles className="size-3" aria-hidden /> welcome offer · single claim · non-expiring
                </p>
                <p className="mt-3 text-xl font-black uppercase tracking-tight sm:text-2xl">
                  activate your complimentary <span className="text-glow text-primary">{SIGNUP_CLAIM_POWER} POWER</span>
                </p>
                <p className="mt-1 max-w-md text-xs font-semibold leading-relaxed text-neutral-400">
                  A starting credit issued by the platform at no charge. It is applied only when you choose to
                  pump a project and does not expire.
                </p>
              </div>
              <Button
                onClick={claim}
                disabled={claiming}
                size="lg"
                className="h-12 shrink-0 rounded-full bg-gradient-to-r from-primary to-hot px-8 text-sm font-black uppercase tracking-widest text-black shadow-[0_10px_36px_-10px_var(--color-primary)] transition-all hover:brightness-110 active:scale-[0.98]"
              >
                {claiming ? <Loader2 className="size-4 animate-spin" /> : `Activate ${SIGNUP_CLAIM_POWER}`}
              </Button>
            </div>
          </div>
        )}

        {user?.handle && (
          <p className="mt-4 text-xs font-bold text-muted-foreground">
            Signed in as <span className="text-foreground">@{user.handle}</span> — the records below are limited to this account.
          </p>
        )}
      </div>

      {/* ── perk purchase cards ── */}
      <div className="glass overflow-hidden rounded-3xl border border-white/10">
        <div className="border-b border-white/10 px-5 py-3">
          <p className="text-[10px] font-black uppercase tracking-[0.28em] text-muted-foreground">
            Credit packs — one-time purchases
          </p>
        </div>
        <div className="grid grid-cols-3 gap-3 p-4 sm:grid-cols-6">
          {BANDS.map((b) => (
            <button
              key={b.key}
              onClick={() => {
                setPendingPack(b.key);
                blip();
                buzz(20);
              }}
              disabled={buying !== null}
              className={cn(
                "group glass-hint flex flex-col items-center gap-1.5 rounded-2xl border p-3 pt-4 transition-all duration-200 hover:-translate-y-0.5 disabled:opacity-60 active:scale-95",
                pendingPack === b.key ? "border-primary ring-2 ring-primary" : "border-white/10 hover:border-primary/40"
              )}
            >
              {buying === b.key ? (
                <Loader2 className="my-3 size-5 animate-spin text-primary" />
              ) : (
                <TierGlyph
                  tier={b.key}
                  aria-hidden
                  className="size-6 transition-transform duration-200 group-hover:scale-110"
                />
              )}
              <span className="text-base font-black tabular-nums leading-none">{fmtInt(b.power)}</span>
              <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">POWER</span>
            </button>
          ))}
        </div>
        {pendingPack && (() => {
          const pack = BANDS.find((b) => b.key === pendingPack);
          if (!pack) return null;
          return (
            <div className="mx-4 mb-2 space-y-3 rounded-2xl border-2 border-primary/50 bg-primary/5 p-4">
              <p className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">
                <ShieldCheck className="size-3.5 shrink-0 text-primary" aria-hidden />
                confirm ur {fmtInt(pack.power)} power pack — ${fmtInt(pack.power / STORAGE_PER_POWER)}
              </p>
              <ul className="space-y-1.5 text-xs font-semibold leading-relaxed">
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 size-3.5 shrink-0 text-primary" strokeWidth={3} />
                  one-time charge of ${fmtInt(pack.power / STORAGE_PER_POWER)} for {fmtInt(pack.power)} power, processed by polar (merchant of record)
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 size-3.5 shrink-0 text-primary" strokeWidth={3} />
                  credits land on ur balance automatically the moment payment clears — a formal deposit receipt is issued under ur account
                </li>
                <li className="flex items-start gap-2">
                  <X className="mt-0.5 size-3.5 shrink-0 text-hot" strokeWidth={3} />
                  final purchase — non-refundable closed-loop site credit, no cash-out, disputes void remaining balance
                </li>
              </ul>
              <Button
                onClick={() => topup(pack.key)}
                disabled={buying !== null}
                size="lg"
                className="h-12 w-full rounded-full bg-gradient-to-r from-primary to-hot text-sm font-black uppercase tracking-widest text-black shadow-[0_10px_36px_-10px_var(--color-primary)] transition-all hover:brightness-110 active:scale-[0.98]"
              >
                {buying === pack.key ? <Loader2 className="size-5 animate-spin" /> : "confirm — go to checkout →"}
              </Button>
              <Button variant="outline" size="sm" disabled={buying !== null} className="w-full rounded-full font-black uppercase tracking-widest" onClick={() => setPendingPack(null)}>
                pick a different size
              </Button>
            </div>
          );
        })()}
        <p className="px-4 pb-4 text-center text-[10px] leading-snug text-muted-foreground">
          Checkout is processed by Polar. Credits are applied to your balance automatically upon confirmation.
        </p>
      </div>

      {/* ── ledger ── */}
      <div className="glass overflow-hidden rounded-3xl border border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
          <p className="text-[10px] font-black uppercase tracking-[0.28em] text-muted-foreground">
            Transaction history
          </p>
          <div className="flex items-center gap-2">
            <div className="flex overflow-hidden rounded-full border border-border/60" role="group" aria-label="filter activities">
              {([
                ["all", "All"],
                ["in", "Credits"],
                ["out", "Debits"],
              ] as [FlowFilter, string][]).map(([val, label]) => (
                <button
                  key={val}
                  onClick={() => {
                    setFlow(val);
                    setPage(1);
                  }}
                  aria-pressed={flow === val}
                  className={cn(
                    "px-3 py-1.5 text-[10px] font-black uppercase tracking-widest transition-colors",
                    flow === val ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                value={qLive}
                onChange={(e) => {
                  setQLive(e.target.value);
                  setPage(1);
                }}
                placeholder="Search transactions…"
                className="h-9 w-40 pl-8 text-xs sm:w-52"
                autoComplete="off"
              />
            </div>
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm font-bold text-muted-foreground">
              {qLive || flow !== "all"
                ? "No transactions match the current filter."
                : "No transactions recorded yet. Activate the welcome credit above or purchase a pack to begin."}
            </p>
          </div>
        ) : (
          <ul
            data-testid="ledger"
            className={cn("divide-y divide-white/5 transition-opacity", loadingList && "opacity-50")}
          >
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
                      ? "Credit purchase"
                      : r.kind === "grant"
                        ? "Promotional credit"
                        : `Pump — ${r.projectId}`}
                  </span>
                  <span className="block truncate text-[11px] font-semibold text-muted-foreground">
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
                    {r.kind === "pack" && (
                      <>
                        {" · "}
                        <a
                          href={`/api/u/polar-link/${r.rid}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 underline decoration-dotted hover:text-foreground"
                        >
                          polar invoice <ExternalLink className="size-2.5" aria-hidden />
                        </a>
                      </>
                    )}
                    {r.flow === "out" && (
                      <>
                        {" · "}
                        <a
                          href={receiptHref("vote", r.rid) ?? "#"}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 underline decoration-dotted hover:text-foreground"
                        >
                          public record <ExternalLink className="size-2.5" aria-hidden />
                        </a>
                      </>
                    )}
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
        POWER is a closed-loop site credit: non-refundable, non-transferable, no cash value. Payment disputes void the remaining balance.
      </p>
    </div>
  );
}
