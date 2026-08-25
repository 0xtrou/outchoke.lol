"use client";

import { useEffect, useState } from "react";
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

  const usd = (p.usdCents / 100).toLocaleString("en-US");

  return (
    <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
      <div className="rounded-2xl border border-border/60 p-3">
        <div className="text-2xl font-black tabular-nums text-primary">
          💵<CountUp value={p.usdCents / 100} format={(n) => `$${n.toLocaleString("en-US")}`} />
        </div>
        <div className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">usd voted</div>
      </div>
      <div className="rounded-2xl border border-border/60 p-3">
        <div className="text-2xl font-black tabular-nums">⚡{p.votes.toLocaleString("en-US")}</div>
        <div className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">votes</div>
      </div>
      <div className="rounded-2xl border border-border/60 p-3">
        <div className="text-2xl font-black tabular-nums">🫳{p.clicks.toLocaleString("en-US")}</div>
        <div className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">chokes</div>
      </div>
      <div className="rounded-2xl border border-border/60 p-3">
        <div className="text-2xl font-black tabular-nums">👁{(p.views ?? 0).toLocaleString("en-US")}</div>
        <div className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">views</div>
      </div>
      <div className="rounded-2xl border border-border/60 p-3">
        <div className="text-2xl font-black tabular-nums">🫱{(p.engagements ?? 0).toLocaleString("en-US")}</div>
        <div className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">engagements</div>
      </div>
      <div className="rounded-2xl border border-border/60 p-3">
        <div className="text-2xl font-black tabular-nums">🔗{(p.linkClicks ?? 0).toLocaleString("en-US")}</div>
        <div className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">links</div>
      </div>
      <div className="rounded-2xl border border-border/60 p-3">
        <div className="text-2xl font-black tabular-nums">⚡{(p.pumpOpens ?? 0).toLocaleString("en-US")}</div>
        <div className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">pumps</div>
      </div>
    </div>
  );
}
