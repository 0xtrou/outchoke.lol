"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface Row {
  rank: number;
  dkey: string;
  display: string;
  handle: string;
  totalCents: number;
  votes: number;
  tier: string;
  donations: number;
  lastTs: number;
}

const MEDALS: Record<number, string> = { 1: "🥇", 2: "🥈", 3: "🥉" };

/** Per-project donator leaderboard with pagination. Refreshes every 15s so
 *  fresh whales appear without a reload; identities arrive pre-truncated. */
export function ProjectDonors({ projectId }: { projectId: string }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; pages: number; rows: Row[] }>({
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
    <div className="flex h-full min-h-0 flex-col">
      <h2 className="shrink-0 text-xs font-black uppercase tracking-widest text-muted-foreground">
        top donators of this product
      </h2>
      <div className="mt-2 min-h-0 flex-1 overflow-y-auto overflow-x-hidden rounded-2xl border border-border/60 no-scrollbar">
        <table className="w-full text-left text-sm">
          <thead className="bg-background/60 text-[10px] uppercase tracking-widest text-muted-foreground">
            <tr>
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">donator</th>
              <th className="hidden px-3 py-2 text-right sm:table-cell">votes</th>
              <th className="hidden px-3 py-2 text-center sm:table-cell">top tier</th>
              <th className="px-3 py-2 text-right">voted</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.dkey} className="border-t border-border/40">
                <td className="px-3 py-2.5 font-black tabular-nums">
                  {MEDALS[r.rank] ?? r.rank}
                </td>
                <td className="max-w-[160px] truncate px-3 py-2.5 font-bold">
                  <Link href={`/u/${r.dkey}`} className="hover:text-primary">
                    {r.handle ? `${r.handle} (${r.display})` : r.display}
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
                  no donators yet — the board is waiting
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {data.pages > 1 && (
        <div className="mt-2 flex items-center justify-end gap-2 text-xs font-black">
          <button
            disabled={page <= 1}
            onClick={() => setPage((v) => Math.max(1, v - 1))}
            className="flex items-center rounded-lg border border-border/60 px-2 py-1 disabled:opacity-30"
          >
            <ChevronLeft className="size-3" /> prev
          </button>
          <span className="tabular-nums text-muted-foreground">
            {page}/{data.pages}
          </span>
          <button
            disabled={page >= data.pages}
            onClick={() => setPage((v) => Math.min(data.pages, v + 1))}
            className="flex items-center rounded-lg border border-border/60 px-2 py-1 disabled:opacity-30"
          >
            next <ChevronRight className="size-3" />
          </button>
        </div>
      )}
    </div>
  );
}
