"use client";

import { Eye, Gauge, Hand, Link2, Rocket, Search, Zap } from "lucide-react";
import { BASE_PATH } from "@/lib/base-path";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fmtInt, toPower } from "@/lib/power";
import { TierGlyph } from "@/components/IconGlyph";
import { CountUp } from "@/components/CountUp";
import type { RankedProject, TierKey } from "@/lib/types";
import { TimeStamp, receiptHref } from "@/lib/time";

interface LiveStatsProps {
  projectId: string;
  initial: RankedProject;
}

/**
 * The details-page stat grid, live. The page itself is server-rendered
 * (SEO); this island polls the board so views / engagements / chokes move
 * while the user is looking at them — even at zero total.
 */
export function LiveStats({ projectId, initial }: LiveStatsProps) {
  const [p, setP] = useState<RankedProject>(initial);

  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(BASE_PATH + "/api/projects", { cache: "no-store" });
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

  const pwrVal = toPower(p.usdCents);
  const tiles = [
    { Icon: Rocket, label: "pumps", value: p.votes },
    { Icon: Hand, label: "chokes", value: p.clicks },
    { Icon: Eye, label: "views", value: p.views ?? 0 },
    { Icon: Link2, label: "links", value: p.linkClicks ?? 0 },
    { Icon: Search, label: "searches", value: p.searches ?? 0 },
    {
      Icon: Gauge,
      label: "score",
      value:
        toPower(p.usdCents) +
        p.clicks * 3 +
        (p.views ?? 0) +
        (p.linkClicks ?? 0) +
        (p.pumpOpens ?? 0),
    },
  ];

  return (
    <div className="mt-2 w-full">
      <div className="flex items-stretch gap-2 text-left">
        <div className="flex min-w-[118px] flex-col items-start justify-center gap-1 rounded-xl border border-border/60 bg-background/40 px-3 py-2">
          <Zap className="mb-1 size-4 text-primary" aria-hidden />
          <div className="text-glow text-3xl font-black tabular-nums leading-none text-primary">
            <CountUp value={pwrVal} format={(n) => fmtInt(n)} />
          </div>
          <div className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">power</div>
        </div>
        <div className="grid flex-1 grid-cols-3 gap-1.5">
          {tiles.map(({ Icon, label, value }) => (
            <div
              key={label}
              className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-border/60 bg-background/40 px-1 py-2 text-center"
            >
              <Icon className="mb-0.5 size-3.5 text-muted-foreground" aria-hidden />
              <div className="text-sm font-black tabular-nums leading-tight">
                <CountUp value={value} />
              </div>
              <div className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">{label}</div>
            </div>
          ))}
        </div>
      </div>

      {p.lastDonor && (
        <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-border/60 bg-background/40 px-2.5 py-1.5 text-[10px] font-bold">
          <TierGlyph tier={(p.lastDonor.tier as TierKey) || "spice"} aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate text-muted-foreground">
            last pumper{" "}
            <span className="text-foreground">{p.lastDonor.display}</span> dropped{" "}
            <span className="text-primary">
              {fmtInt(toPower(p.lastDonor.amountCents))} power
            </span>
          </span>
            <span className="ml-auto shrink-0 text-muted-foreground">
              {receiptHref("vote", p.lastDonor?.rid) ? (
                <Link
                  href={receiptHref("vote", p.lastDonor?.rid)!}
                  className="underline-offset-2 hover:text-primary hover:underline"
                >
                  <TimeStamp ts={p.lastDonor.ts} kind="both" />
                </Link>
              ) : (
                <TimeStamp ts={p.lastDonor.ts} kind="both" />
              )}
            </span>
        </div>
      )}
    </div>
  );
}
