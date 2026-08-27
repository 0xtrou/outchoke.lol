"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays } from "lucide-react";

interface DayRow {
  day: string;
  amount: number;
  pumps: number;
  chokes: number;
  topMsg?: string;
  topWho?: string | null;
  topRid?: number;
}

/** Details-page daily recap — last 7 UTC days of pump/choke activity for one
 *  project, straight off the ledger rollup. Fails quiet when a day is empty. */
export function ProjectRecap({ projectId }: { projectId: string }) {
  const [days, setDays] = useState<DayRow[]>([]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(
          `/api/project-day-digest?project=${encodeURIComponent(projectId)}&days=7`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = (await res.json()) as { days?: DayRow[] };
        if (alive && Array.isArray(data.days)) setDays(data.days);
      } catch {
        /* keep last */
      }
    };
    void load();
    const t = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [projectId]);

  if (!days.length) return null;

  return (
    <div className="mt-8 rounded-2xl border border-border/60 p-4 text-left">
      <p className="mb-3 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
        <CalendarDays aria-hidden className="size-3" /> the recent days · utc
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border/60 text-[10px] uppercase tracking-widest text-muted-foreground">
              <th className="py-1.5 pr-3 font-black">day</th>
              <th className="py-1.5 pr-3 text-right font-black">pumped</th>
              <th className="py-1.5 pr-3 text-right font-black">pumps</th>
              <th className="py-1.5 pr-3 text-right font-black">chokes</th>
              <th className="hidden py-1.5 font-black sm:table-cell">top quote</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => {
              const top =
                d.topMsg && d.topMsg.length > 64
                  ? `${d.topMsg.slice(0, 61)}...`
                  : d.topMsg;
              return (
                <tr key={d.day} className="border-b border-border/40 last:border-0">
                  <td className="py-2 pr-3 font-bold tabular-nums">{d.day}</td>
                  <td className="py-2 pr-3 text-right font-black tabular-nums text-primary">
                    {(d.amount / 100).toLocaleString("en-US")}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">{d.pumps}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{d.chokes}</td>
                  <td className="hidden py-2 sm:table-cell">
                    {top ? (
                      d.topRid ? (
                        <Link
                          href={`/receipts/pump/${d.topRid}`}
                          className="line-clamp-1 italic text-muted-foreground hover:text-foreground"
                          title={d.topWho ? `top quote by ${d.topWho}` : "top quote"}
                        >
                          “{top}”
                        </Link>
                      ) : (
                        <span className="line-clamp-1 italic text-muted-foreground">“{top}”</span>
                      )
                    ) : (
                      <span className="text-muted-foreground/50">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
