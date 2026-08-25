"use client";

import { useEffect, useState } from "react";
import { TIERS } from "@/lib/tiers";
import { CountUp } from "@/components/CountUp";
import type { RankedProject } from "@/lib/types";

interface LiveStatsProps {
  projectId: string;
  initial: RankedProject;
}

/**
 * The details-page stat grid, live. The page itself is server-rendered
 * (SEO); this island polls the board so views / engagements / chokes move
 * while the user is looking at them — even with zero dollars pumped.
 */
export function LiveStats({ projectId, initial }: LiveStatsProps) {
  const [p, setP] = useState<RankedProject>(initial);

  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch("/api/projects", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { projects?: RankedProject[] };
        const next = data.projects?.find((x) => x.id === projectId);
        if (!cancelled && next) setP(next);
      } catch {
        /* transient — next tick retries */
      }
    };
    const t = setInterval(poll, 6_000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [projectId]);

  const usd = p.usdCents / 100;

  return (
    <div className="mt-2 w-full">
      <div className="flex items-stretch gap-2 text-left">
        <div className="flex min-w-[118px] flex-col items-start justify-center gap-1 rounded-xl border border-border/60 bg-background/40 px-3 py-2">
          <div className="text-sm leading-none">💵</div>
          <div className="text-glow text-3xl font-black tabular-nums leading-none text-primary">
            <CountUp value={usd} format={(n) => `$${n.toLocaleString("en-US")}`} />
          </div>
          <div className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">voted</div>
        </div>
        <div className="grid flex-1 grid-cols-3 gap-1.5">
          {[
            { icon: "⚡", label: "votes", value: p.votes },
            { icon: "🫳", label: "chokes", value: p.clicks },
            { icon: "👁️", label: "views", value: p.views ?? 0 },
            { icon: "🔗", label: "links", value: p.linkClicks ?? 0 },
            { icon: "🚀", label: "pumps", value: p.pumpOpens ?? 0 },
            { icon: "🫱", label: "engagements", value: p.engagements ?? 0 },
          ].map((t) => (
            <div
              key={t.label}
              className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-border/60 bg-background/40 px-1 py-2 text-center"
            >
              <div className="text-sm leading-none">{t.icon}</div>
              <div className="text-sm font-black tabular-nums leading-tight">
                <CountUp value={t.value} />
              </div>
              <div className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">{t.label}</div>
            </div>
          ))}
        </div>
      </div>

      {p.lastDonor && (
        <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-border/60 bg-background/40 px-2.5 py-1.5 text-[10px] font-bold">
          <span className="text-sm leading-none">
            {TIERS.find((t) => t.key === p.lastDonor?.tier)?.emoji ?? "💸"}
          </span>
          <span className="truncate text-muted-foreground">
            last donor{" "}
            <span className="text-foreground">{p.lastDonor.display}</span> dropped{" "}
            <span className="text-primary">
              ${(p.lastDonor.amountCents / 100).toLocaleString("en-US")}
            </span>
          </span>
          <span className="ml-auto shrink-0 text-muted-foreground">
            {new Date(p.lastDonor.ts).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
          </span>
        </div>
      )}
    </div>
  );
}
