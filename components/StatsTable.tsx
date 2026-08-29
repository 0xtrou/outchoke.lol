"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Eye } from "lucide-react";
import type { RankedProject } from "@/lib/types";
import { fmtInt, toPower } from "@/lib/power";
import { Logo } from "@/components/Logo";
import { cn } from "@/lib/utils";

const PER_PAGE = 10;

/** Every project, every metric — paginated for long boards. */
export function StatsTable({ projects }: { projects: RankedProject[] }) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(projects.length / PER_PAGE));
  const safePage = Math.min(page, pages - 1);
  const rows = projects.slice(safePage * PER_PAGE, safePage * PER_PAGE + PER_PAGE);
  const fmtPwr = (n: number) => fmtInt(toPower(n));

  return (
    <div>
      <div className="mt-3 overflow-x-auto rounded-2xl border border-border/60">
        <table className="w-full table-fixed text-left text-xs" style={{ minWidth: 560 }}>
          <thead>
            <tr className="border-b border-border/60 text-[10px] uppercase tracking-widest text-muted-foreground">
              <th className="w-10 px-2 py-2.5 font-black">#</th>
              <th className="px-3 py-2.5 font-black">project</th>
              <th className="w-20 px-2 py-2.5 text-right font-black">power</th>
              <th className="w-16 px-2 py-2.5 text-right font-black">pumps</th>
              <th className="w-16 px-2 py-2.5 text-right font-black">chokes</th>
              <th className="px-3 py-2.5 text-right font-black">
                <span className="inline-flex items-center gap-1"><Eye aria-hidden className="size-3" /> views</span>
              </th>
              <th className="w-16 px-2 py-2.5 text-right font-black">eng</th>
              <th className="w-16 px-2 py-2.5 text-right font-black">ppc</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {rows.map((p) => (
              <tr key={p.id} className="border-b border-border/40 last:border-0">
                <td className="w-10 px-2 py-2.5 font-black">{p.rank}</td>
                <td className="px-3 py-2.5">
                  <Link
                    href={`/product/${p.id}/details`}
                    className="flex items-center gap-1.5 font-black uppercase hover:text-primary"
                  >
                    <Logo
                      projectId={p.id}
                      icon={p.icon}
                      alt={`${p.name} logo`}
                      className="h-5 w-5"
                    />{" "}
                    {p.name}
                  </Link>
                </td>
                <td className="w-20 px-2 py-2.5 text-right font-black text-primary">{fmtPwr(p.usdCents)}</td>
                <td className="w-16 px-2 py-2.5 text-right">{p.votes.toLocaleString("en-US")}</td>
                <td className="w-16 px-2 py-2.5 text-right">{p.clicks.toLocaleString("en-US")}</td>
                <td className="px-3 py-2.5 text-right">{(p.views ?? 0).toLocaleString("en-US")}</td>
                <td className="px-3 py-2.5 text-right">
                  {(p.engagements ?? 0).toLocaleString("en-US")}
                </td>
                <td className="w-16 px-2 py-2.5 text-right font-bold">
                  {fmtInt(toPower(p.usdCents) / Math.max(p.clicks, 1))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-2">
          <button
            onClick={() => setPage((v) => Math.max(0, v - 1))}
            disabled={safePage === 0}
            className="glass flex size-9 items-center justify-center rounded-full border disabled:opacity-30"
            aria-label="previous page"
          >
            <ChevronLeft className="size-4" />
          </button>
          {Array.from({ length: pages }).map((_, i) => (
            <button
              key={i}
              onClick={() => setPage(i)}
              className={cn(
                "size-9 rounded-full border text-xs font-black tabular-nums transition-colors",
                i === safePage
                  ? "border-primary bg-primary text-black"
                  : "glass border-border text-muted-foreground hover:text-foreground"
              )}
              aria-label={`page ${i + 1}`}
              aria-current={i === safePage}
            >
              {i + 1}
            </button>
          ))}
          <button
            onClick={() => setPage((v) => Math.min(pages - 1, v + 1))}
            disabled={safePage === pages - 1}
            className="glass flex size-9 items-center justify-center rounded-full border disabled:opacity-30"
            aria-label="next page"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}
