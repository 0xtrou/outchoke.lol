"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Banknote, ChevronLeft, ChevronRight, Hand, Sparkles, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { TimeStamp, receiptHref } from "@/lib/time";
import { RankBadge } from "@/components/RankBadge";

interface DonorRow {
  rank: number;
  dkey: string;
  who: string;
  totalCents: number;
  votes: number;
  tier: string;
  donations: number;
  lastTs: number;
}

interface HistoryRow {
  rid?: number;
  kind: "vote" | "choke" | "submit";
  ts: number;
  who: string;
  dkey: string;
  tier: string;
  amountCents: number;
  msg?: string;
  rating?: number;
}

function WhenCell({ kind, ts, rid }: { kind: "vote" | "choke" | "submit"; ts: number; rid?: number }) {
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

/** Receipt-content cell: truncated action message, whole cell deep-links to
 *  the receipt page when an rid exists. Empty messages stay quiet. */
function MsgCell({ kind, msg, rid }: { kind: "vote" | "choke" | "submit"; msg?: string; rid?: number }) {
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

function Pager({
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

function WhoLabel({ row }: { row: HistoryRow }) {
  const icon =
    row.kind === "choke" ? (
      <Hand aria-hidden className="size-3.5 text-hot" />
    ) : row.kind === "submit" ? (
      <Sparkles aria-hidden className="size-3.5 text-primary" />
    ) : (
      <Banknote aria-hidden className="size-3.5 text-primary" />
    );
  const verb =
    row.kind === "choke" ? "choked it" : row.kind === "submit" ? "listed it" : "pumped";
  const tone = row.kind === "choke" ? "text-hot" : "text-primary";
  return (
    <>
      <span className={cn("inline-flex items-center gap-1 font-bold", tone)}>
        {icon}
        {row.kind === "vote" && row.dkey ? (
          <Link href={`/u/${row.dkey}`} className="hover:underline">
            {row.who || "anon"}
          </Link>
        ) : (
          row.who || "anon"
        )}
      </span>{" "}
      <span className="text-muted-foreground">{verb}</span>
    </>
  );
}

/** Live activity feed — every pump/choke/listing receipt as its own row,
 *  newest first, including what was said and how it was rated. The message
 *  column is the wide one and always links through to the receipt page when
 *  one exists. Identity stays show-gated server-side (`who` comes resolved). */
function HistoryTable({ projectId }: { projectId: string }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; pages: number; rows: HistoryRow[] }>({
    total: 0,
    pages: 1,
    rows: [],
  });

  const load = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/project-history?project=${encodeURIComponent(projectId)}&page=${page}`,
        { cache: "no-store" }
      );
      if (res.ok) setData(await res.json());
    } catch {
      /* keep last slice */
    }
  }, [projectId, page]);

  useEffect(() => {
    load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mt-2 min-h-0 flex-1 overflow-y-auto rounded-2xl border border-border/60">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="sticky top-0 z-10 bg-background text-[10px] uppercase tracking-widest text-muted-foreground">
            <tr>
              <th className="px-3 py-2">event</th>
              <th className="hidden w-[45%] px-3 py-2 sm:table-cell">said</th>
              <th className="hidden w-20 px-3 py-2 text-center sm:table-cell">rated</th>
              <th className="hidden w-20 px-3 py-2 text-center sm:table-cell">perk</th>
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
                    <WhoLabel row={r} />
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
                        ${(r.amountCents / 100).toLocaleString("en-US")}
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
                  no moves yet — be the first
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

/** All-time per-pump leaderboard. One resolved identity label per pumper
 *  (latest opted-in name, else their stable anon# tag), plus volume, receipt
 *  count, perk tier and recency now that the table owns full page width. */
function TopPumpersTable({ projectId }: { projectId: string }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; pages: number; rows: DonorRow[] }>({
    total: 0,
    pages: 1,
    rows: [],
  });

  const load = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/project-donors?project=${encodeURIComponent(projectId)}&page=${page}`,
        { cache: "no-store" }
      );
      if (res.ok) setData(await res.json());
    } catch {
      /* keep last slice */
    }
  }, [projectId, page]);

  useEffect(() => {
    load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mt-2 min-h-0 flex-1 overflow-y-auto rounded-2xl border border-border/60">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="sticky top-0 z-10 bg-background text-[10px] uppercase tracking-widest text-muted-foreground">
            <tr>
              <th className="px-3 py-2">pumper</th>
              <th className="hidden w-16 px-3 py-2 text-right sm:table-cell">receipts</th>
              <th className="hidden w-16 px-3 py-2 text-right sm:table-cell">pumps</th>
              <th className="hidden w-24 px-3 py-2 text-center md:table-cell">top perk</th>
              <th className="hidden w-28 px-3 py-2 text-right lg:table-cell">last active</th>
              <th className="w-24 px-3 py-2 text-right">pumped</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.dkey} className="border-t border-border/40">
                <td className="px-3 py-2.5 font-bold">
                  {/* badge rides inline with the name (same shape as /u rows);
                      min-w-0 lets the link truncate while the badge stays whole */}
                  <span className="flex min-w-0 items-center gap-2">
                    <RankBadge rank={r.rank} />
                    <Link href={`/u/${r.dkey}`} className="min-w-0 truncate hover:text-primary hover:underline">
                      {r.who}
                    </Link>
                    <span className="shrink-0 text-[10px] font-normal text-muted-foreground sm:hidden">
                      ×{r.donations}
                    </span>
                  </span>
                </td>
                <td className="hidden px-3 py-2.5 text-right tabular-nums sm:table-cell">{r.donations}</td>
                <td className="hidden px-3 py-2.5 text-right tabular-nums sm:table-cell">{r.votes}</td>
                <td className="hidden px-3 py-2.5 text-center uppercase md:table-cell">{r.tier}</td>
                <td className="hidden whitespace-nowrap px-3 py-2.5 text-right text-xs text-muted-foreground lg:table-cell">
                  <TimeStamp ts={r.lastTs} kind="both" />
                </td>
                <td className="px-3 py-2.5 text-right font-black tabular-nums text-primary">
                  ${(r.totalCents / 100).toLocaleString("en-US")}
                </td>
              </tr>
            ))}
            {!data.rows.length && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">
                  no pumpers yet — the board is waiting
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

type Tab = "history" | "pumpers";

/** Details-page tables: live pump+choke history feed + all-time top pumpers. */
export function ProjectDonors({ projectId }: { projectId: string }) {
  const [tab, setTab] = useState<Tab>("history");

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <div className="flex gap-1 rounded-full border border-border/60 p-0.5">
          {(
            [
              ["history", "history"],
              ["pumpers", "top pumpers"],
            ] as Array<[Tab, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              aria-pressed={tab === key}
              className={cn(
                "rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-widest transition-colors",
                tab === key ? "bg-primary text-black" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {tab === "history" ? (
        <HistoryTable projectId={projectId} />
      ) : (
        <TopPumpersTable projectId={projectId} />
      )}
    </div>
  );
}
