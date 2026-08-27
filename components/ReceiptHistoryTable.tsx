"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Hand, Search, Sparkles, Star, Zap } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { fmtInt, toPower } from "@/lib/power";
import { TimeStamp, receiptHref } from "@/lib/time";
import { anonProfileHref, handleProfileHref } from "@/lib/anon";
import { Logo } from "@/components/Logo";

export interface ReceiptRow {
  rid?: number;
  kind: "vote" | "choke" | "submit";
  ts: number;
  /** resolved identity label — only surfaces carry it when the projection sends it */
  who?: string;
  dkey?: string;
  uid?: string;
  tier: string;
  amountCents: number;
  msg?: string;
  rating?: number;
  /** donor mode: which product the receipt belongs to */
  projectId?: string;
}

interface ReceiptPage {
  total: number;
  pages: number;
  rows: ReceiptRow[];
}

/** Read-only star row off a receipt's rating; unrated renders as a dash. */
function Stars({ value }: { value?: number }) {
  const n = Math.min(Math.max(value ?? 0, 0), 5);
  if (n < 1) return <span className="text-muted-foreground/40">—</span>;
  return (
    <span className="inline-flex items-center gap-0.5" title={`${n}/5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          aria-hidden
          className={cn("size-3", i <= n ? "fill-primary text-primary" : "text-muted-foreground/30")}
        />
      ))}
    </span>
  );
}

function KindIcon({ kind }: { kind: ReceiptRow["kind"] }) {
  // inline-block: tw v4 preflight makes svg block, which would drop the icon
  // onto its own row inside these plain-flow cells
  if (kind === "choke") return <Hand aria-hidden className="inline-block size-3.5 text-hot" />;
  if (kind === "submit") return <Sparkles aria-hidden className="inline-block size-3.5 text-primary" />;
  return <Zap aria-hidden className="inline-block size-3.5 text-primary" />;
}

const VERB: Record<ReceiptRow["kind"], string> = {
  choke: "choked",
  submit: "listed",
  vote: "pumped",
};

/** Receipt-content cell: truncated action message, whole cell deep-links to
 *  the receipt page when an rid exists. Empty messages stay quiet. */
function MsgCell({ kind, msg, rid }: { kind: ReceiptRow["kind"]; msg?: string; rid?: number }) {
  if (!msg) return <span className="text-muted-foreground/40">—</span>;
  const body = <span className="line-clamp-1 italic">“{msg}”</span>;
  const href = receiptHref(kind, rid);
  if (!href) {
    return <span className="text-muted-foreground" title={msg}>{body}</span>;
  }
  return (
    <Link href={href} className="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline" title={msg}>
      {body}
    </Link>
  );
}

function WhenCell({ kind, ts, rid }: { kind: ReceiptRow["kind"]; ts: number; rid?: number }) {
  const href = receiptHref(kind, rid);
  if (!href) {
    return <TimeStamp ts={ts} kind="both" />;
  }
  return (
    <Link href={href} className="underline-offset-2 hover:text-primary hover:underline">
      <TimeStamp ts={ts} kind="both" />
    </Link>
  );
}

export function Pager({
  page,
  pages,
  onPage,
}: {
  page: number;
  pages: number;
  onPage: (next: number) => void;
}) {
  if (pages <= 1) return null;
  return (
    <div className="mt-2 flex shrink-0 items-center justify-end gap-2 text-xs font-black">
      <button
        disabled={page <= 1}
        onClick={() => onPage(Math.max(1, page - 1))}
        className="flex items-center rounded-lg border border-border/60 px-2 py-1 disabled:opacity-30"
      >
        <ChevronLeft className="size-3" /> prev
      </button>
      <span className="tabular-nums text-muted-foreground">
        {page}/{pages}
      </span>
      <button
        disabled={page >= pages}
        onClick={() => onPage(Math.min(pages, page + 1))}
        className="flex items-center rounded-lg border border-border/60 px-2 py-1 disabled:opacity-30"
      >
        next <ChevronRight className="size-3" />
      </button>
    </div>
  );
}

/**
 * The one receipt-feed table, used by the details page (mode="project": a
 * single product's pump/choke/listing stream) and pumper pages
 * (mode="donor": one identity's receipts across products). Identity is the
 * show-gated label straight off the projections; the message column is the
 * wide one and always deep-links its receipt when an rid exists. Rows reload
 * every 15s while mounted.
 */
export function ReceiptHistoryTable({
  load,
  mode,
  search = false,
}: {
  load: (page: number, q: string) => Promise<ReceiptPage>;
  mode: "project" | "donor";
  search?: boolean;
}) {
  const [page, setPage] = useState(1);
  const [qLive, setQLive] = useState("");
  const [data, setData] = useState<ReceiptPage>({ total: 0, pages: 1, rows: [] });
  const firstFetch = useRef(true);
  const viewRef = useRef({ page, qLive });
  viewRef.current = { page, qLive };

  const fetchPage = useCallback(
    async (p: number, q: string) => {
      try {
        const res = await load(p, q);
        if (res) setData(res);
      } catch {
        /* keep last slice */
      }
    },
    [load]
  );

  useEffect(() => {
    if (firstFetch.current) {
      firstFetch.current = false;
      void fetchPage(page, qLive.trim());
      return;
    }
    const t = setTimeout(() => void fetchPage(page, qLive.trim()), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchPage, page, qLive]);

  useEffect(() => {
    const t = setInterval(() => {
      void fetchPage(viewRef.current.page, viewRef.current.qLive.trim());
    }, 15_000);
    return () => clearInterval(t);
  }, [fetchPage]);

  const emptyCopy =
    mode === "project" ? "no moves yet — be the first" : "nothing here yet";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {search && (
        <div className="flex items-center justify-end gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={qLive}
              onChange={(e) => {
                setQLive(e.target.value);
                setPage(1);
              }}
              placeholder="Search receipts…"
              className="h-8 w-40 pl-8 text-xs sm:w-52"
              autoComplete="off"
            />
          </div>
        </div>
      )}
      <div className="mt-2 min-h-0 flex-1 overflow-y-auto rounded-2xl border border-border/60">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="sticky top-0 z-10 bg-background text-[10px] uppercase tracking-widest text-muted-foreground">
            <tr>
              <th className={cn("px-3 py-2", mode === "donor" ? "w-[26%] max-sm:w-[36%]" : "w-[24%]")}>event</th>
              <th className="hidden w-[28%] px-3 py-2 sm:table-cell">said</th>
              <th className="hidden w-20 px-3 py-2 text-center sm:table-cell">rated</th>
              <th className="hidden w-20 px-3 py-2 text-center sm:table-cell">size</th>
              <th className="w-20 px-3 py-2 text-right">amount</th>
              <th className="w-28 px-3 py-2 text-right">when</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r, i) => {
              const key = `r-${r.rid ?? `${r.ts}-${i}`}`;
              const perks =
                r.kind === "vote" ? (
                  <td className="hidden px-3 py-2.5 text-center uppercase sm:table-cell">{r.tier}</td>
                ) : (
                  <td className="hidden px-3 py-2.5 text-center text-muted-foreground sm:table-cell">—</td>
                );
              return (
                <tr key={key} className="border-t border-border/40">
                  <td className="max-w-0 truncate px-3 py-2.5 font-bold">
                    {mode === "project" ? (
                      <>
                        <KindIcon kind={r.kind} />{" "}
                        {r.dkey ? (
                          <Link href={`/u/${r.dkey}`} className="font-bold text-primary hover:underline">
                            {r.who || "anon"}
                          </Link>
                        ) : handleProfileHref(r.who) ? (
                          <Link
                            href={handleProfileHref(r.who)!}
                            title="pumper profile"
                            className={cn(
                              "inline-flex items-center gap-1 font-bold underline-offset-2 hover:text-primary hover:underline",
                              r.kind === "choke" ? "text-hot" : "text-primary"
                            )}
                          >
                            {r.who || "anon"}
                          </Link>
                        ) : anonProfileHref(r.uid ?? r.who) ? (
                          <Link
                            href={anonProfileHref(r.uid ?? r.who)!}
                            title="anon profile"
                            className={cn(
                              "inline-flex items-center gap-1 font-bold underline-offset-2 hover:text-primary hover:underline",
                              r.kind === "choke" ? "text-hot" : "text-primary"
                            )}
                          >
                            {r.who || "anon"}
                          </Link>
                        ) : (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 font-bold",
                              r.kind === "choke" ? "text-hot" : "text-primary"
                            )}
                          >
                            {r.who || "anon"}
                          </span>
                        )}{" "}
                        <span className="text-muted-foreground">{VERB[r.kind]} it</span>
                      </>
                    ) : (
                      <>
                        <KindIcon kind={r.kind} />{" "}
                        <Link href={`/p/${r.projectId}`} className="text-primary hover:underline">
                          {r.projectId ? (
                            <Logo
                              projectId={r.projectId}
                              icon={null}
                              alt=""
                              className="relative -top-px mr-1"
                              style={{ width: 16, height: 16 }}
                            />
                          ) : null}
                          {r.projectId}
                        </Link>{" "}
                        <span className="text-muted-foreground">{VERB[r.kind]}</span>
                      </>
                    )}
                    {/* xs: quote rides under the identity; ≥sm it gets its own wide column */}
                    <span className="block truncate text-xs font-normal sm:hidden">
                      <MsgCell kind={r.kind} msg={r.msg} rid={r.rid} />
                    </span>
                  </td>
                  <td className="hidden px-3 py-2.5 sm:table-cell">
                    <MsgCell kind={r.kind} msg={r.msg} rid={r.rid} />
                  </td>
                  <td className="hidden px-3 py-2.5 sm:table-cell">
                    <Stars value={r.rating} />
                  </td>
                  {perks}
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">
                    {r.kind === "vote" ? (
                      <span className="font-black tabular-nums text-primary">
                        {fmtInt(toPower(r.amountCents))}
                      </span>
                    ) : r.kind === "submit" ? (
                      <span className="text-[10px] uppercase tracking-wide text-muted-foreground">listing</span>
                    ) : (
                      <span className="tabular-nums text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right text-xs text-muted-foreground">
                    <WhenCell kind={r.kind} ts={r.ts} rid={r.rid} />
                  </td>
                </tr>
              );
            })}
            {!data.rows.length && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">
                  {data.total === 0 && qLive.trim() !== ""
                    ? "nothing matches that search"
                    : emptyCopy}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager page={page} pages={data.pages} onPage={setPage} />
    </div>
  );
}
