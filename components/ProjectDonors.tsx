"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Banknote, ChevronLeft, ChevronRight, Hand, Sparkles } from "lucide-react";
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

/** Live activity feed — every pump and choke as individual rows, newest
 *  first. Identity is the per-receipt, show-gated `who` label (@handle,
 *  anon# tag or legacy nickname) straight off the projection; chokes link
 *  nowhere, pumps deep-link their pumper page when a key exists. */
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
              <th className="hidden w-14 px-3 py-2 text-center sm:table-cell">perk</th>
              <th className="w-24 px-3 py-2 text-right">amount</th>
              <th className="w-28 px-3 py-2 text-right">when</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r, i) => {
              const when = <WhenCell kind={r.kind} ts={r.ts} rid={r.rid} />;
              return r.kind === "submit" ? (
                <tr key={`s-${r.rid ?? `${r.ts}-${i}`}`} className="border-t border-border/40">
                  <td className="truncate px-3 py-2.5 font-bold">
                    <span className="inline-flex items-center gap-1 text-primary">
                      <Sparkles aria-hidden className="size-3.5" />
                      {r.who || "anon"}
                    </span>{" "}
                    <span className="text-muted-foreground">listed it</span>
                  </td>
                  <td className="hidden px-3 py-2 text-center text-muted-foreground sm:table-cell">—</td>
                  <td className="px-3 py-2.5 text-right text-[10px] uppercase tracking-wide text-muted-foreground">listing</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right text-xs text-muted-foreground">
                    {when}
                  </td>
                </tr>
              ) : r.kind === "choke" ? (
                <tr key={`c-${r.rid ?? `${r.ts}-${i}`}`} className="border-t border-border/40">
                  <td className="truncate px-3 py-2.5 font-bold">
                    <span className="inline-flex items-center gap-1 text-hot">
                      <Hand aria-hidden className="size-3.5" />
                      {r.who || "anon"}
                    </span>{" "}
                    <span className="text-muted-foreground">choked it</span>
                  </td>
                  <td className="hidden px-3 py-2 text-center text-muted-foreground sm:table-cell">—</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">—</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right text-xs text-muted-foreground">
                    {when}
                  </td>
                </tr>
              ) : (
                <tr key={`v-${r.rid ?? `${r.ts}-${i}`}`} className="border-t border-border/40">
                  <td className="truncate px-3 py-2.5 font-bold">
                    <Banknote aria-hidden className="inline size-3.5 text-primary" />{" "}
                    {r.dkey ? (
                      <Link href={`/u/${r.dkey}`} className="hover:text-primary">
                        {r.who}
                      </Link>
                    ) : (
                      r.who
                    )}
                    {" "}
                    <span className="text-muted-foreground">pumped</span>
                  </td>
                  <td className="hidden px-3 py-2 text-center uppercase sm:table-cell">{r.tier}</td>
                  <td className="px-3 py-2.5 text-right font-black tabular-nums text-primary">
                    ${(r.amountCents / 100).toLocaleString("en-US")}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right text-xs text-muted-foreground">
                    {when}
                  </td>
                </tr>
              );
            })}
            {!data.rows.length && (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">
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
 *  (latest opted-in name, else their stable anon# tag). */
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
              <th className="w-12 px-3 py-2">#</th>
              <th className="px-3 py-2">pumper</th>
              <th className="hidden w-16 px-3 py-2 text-right sm:table-cell">pumps</th>
              <th className="hidden w-20 px-3 py-2 text-center sm:table-cell">top perk</th>
              <th className="w-28 px-3 py-2 text-right">pumped</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.dkey} className="border-t border-border/40">
                <td className="px-3 py-2.5">
                  <RankBadge rank={r.rank} />
                </td>
                <td className="truncate px-3 py-2.5 font-bold">
                  <Link href={`/u/${r.dkey}`} className="hover:text-primary">
                    {r.who}
                  </Link>
                  <span className="ml-1.5 text-[10px] text-muted-foreground">
                    ×{r.donations}
                  </span>
                </td>
                <td className="hidden px-3 py-2.5 text-right tabular-nums sm:table-cell">{r.votes}</td>
                <td className="hidden px-3 py-2 text-center uppercase sm:table-cell">{r.tier}</td>
                <td className="px-3 py-2.5 text-right font-black tabular-nums text-primary">
                  ${(r.totalCents / 100).toLocaleString("en-US")}
                </td>
              </tr>
            ))}
            {!data.rows.length && (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">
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
