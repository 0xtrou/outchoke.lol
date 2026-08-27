"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { fmtInt, toPower } from "@/lib/power";
import { TimeStamp } from "@/lib/time";
import { RankBadge } from "@/components/RankBadge";
import { Pager, ReceiptHistoryTable } from "@/components/ReceiptHistoryTable";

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

/** All-time per-pump leaderboard. One resolved identity label per pumper
 *  (latest opted-in name, else their stable anon# tag), plus volume, receipt
 *  count, perk tier and recency. The rank badge flows inline with the name
 *  (same shape as /u rows) so podium pills never fight their column. */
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
              <th className="hidden w-24 px-3 py-2 text-center md:table-cell">top size</th>
              <th className="hidden w-28 px-3 py-2 text-right lg:table-cell">last active</th>
              <th className="w-24 px-3 py-2 text-right">power</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.dkey} className="border-t border-border/40">
                <td className="px-3 py-2.5 font-bold">
                  {/* badge rides inline with the name; min-w-0 lets the link
                      truncate while the badge stays whole */}
                  <span className="flex min-w-0 items-center gap-2">
                    <RankBadge rank={r.rank} />
                    {/* anon# uids carry a fragment-breaking '#'; all three
                        /u namespaces must ride encoded */}
                    <Link href={`/u/${encodeURIComponent(r.dkey)}`} className="min-w-0 truncate hover:text-primary hover:underline">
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
                  ${fmtInt(toPower(r.totalCents))}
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

/** Details-page tables: live receipt history + all-time top pumpers. */
export function ProjectDonors({ projectId }: { projectId: string }) {
  const [tab, setTab] = useState<Tab>("history");

  const loadHistory = useCallback(async (p: number) => {
    const res = await fetch(
      `/api/project-history?project=${encodeURIComponent(projectId)}&page=${p}`,
      { cache: "no-store" }
    );
    if (!res.ok) throw new Error("bad response");
    return res.json();
  }, [projectId]);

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
        <ReceiptHistoryTable load={loadHistory} mode="project" />
      ) : (
        <TopPumpersTable projectId={projectId} />
      )}
    </div>
  );
}
