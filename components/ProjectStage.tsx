"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import Link from "next/link";
import { Banknote, Eye, Hand, Link2, Rocket, Share2, Users, Zap } from "lucide-react";
import { CountUp } from "@/components/CountUp";
import { RankBadge } from "@/components/RankBadge";
import { useTermsDeclined } from "@/components/TermsGate";
import { Logo } from "@/components/Logo";
import { TimeStamp, receiptHref } from "@/lib/time";
import { ShareSheet } from "@/components/ShareSheet";
import { ChokeModal } from "@/components/ChokeModal";
import { Button } from "@/components/ui/button";
import { TierGlyph } from "@/components/IconGlyph";
import { cn } from "@/lib/utils";
import type { RankedProject, TierKey } from "@/lib/types";

const Candles = dynamic(() => import("@/components/Candles").then((m) => m.Candles), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-[9px] font-black uppercase tracking-widest text-muted-foreground">
      loading chart…
    </div>
  ),
});

const TFS: Array<[string, number]> = [
  ["1M", 60],
  ["15M", 900],
  ["1H", 3600],
  ["1D", 86400],
];

// Module-scope formatter — constructing Intl.NumberFormat per render added
// up fast across ~9 tiles per slide × every commit.
const compactFmt = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const fmt = (n: number) => compactFmt.format(n);

interface ProjectStageProps {
  project: RankedProject;
  active: boolean;
  onPump: (p: RankedProject) => void;
  onSpark: (p: RankedProject, x: number, y: number, doubleTap: boolean) => void;
  onEngage: (projectId: string, delta?: number, kind?: "view" | "link" | "pump") => void;
}

/**
 * TikTok stage for /p/: centered video-style column, CTAs hugging its right
 * edge, last-pumper strip in flow between the stats tiles and the chart.
 */
export function ProjectStage({ project, active, onPump, onSpark, onEngage }: ProjectStageProps) {
  const declined = useTermsDeclined();
  const [tf, setTf] = useState(900);
  const [shareOpen, setShareOpen] = useState(false);
  const [chokeOpen, setChokeOpen] = useState(false);
  const lastTapRef = useRef(0);
  const usd = project.usdCents / 100;
  const score =
    (project.clicks ?? 0) * 3 +
    (project.views ?? 0) +
    (project.linkClicks ?? 0) +
    (project.pumpOpens ?? 0);

  function handleTap(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("button, a, input, [role=button]")) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    const now = Date.now();
    const doubleTap = now - lastTapRef.current < 320;
    lastTapRef.current = now;
    onSpark(project, x, y, doubleTap);
  }

  const tiles = [
    { Icon: Zap, label: "pumps", value: project.votes },
    { Icon: Hand, label: "chokes", value: project.clicks },
    { Icon: Eye, label: "views", value: project.views ?? 0 },
    { Icon: Link2, label: "links", value: project.linkClicks ?? 0 },
    { Icon: Rocket, label: "opens", value: project.pumpOpens ?? 0 },
    { Icon: Users, label: "engagements", value: project.engagements ?? 0 },
  ];

  return (
    <section
      className={cn(
        "relative flex h-[100dvh] snap-start snap-always items-center justify-center overflow-hidden px-4 pb-[clamp(3.5rem,8dvh,5rem)] pt-[clamp(3.25rem,6dvh,4.5rem)] max-sm:pb-[calc(env(safe-area-inset-bottom)+3.75rem)] max-sm:pt-[calc(env(safe-area-inset-top)+2.75rem)] lg:pl-64",
        active ? "z-10" : "z-0"
      )}
      aria-label={project.name}
    >
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 size-[80vmin] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-0 blur-3xl dark:opacity-25"
        style={{ background: "radial-gradient(circle, var(--color-primary), transparent 60%)" }}
        aria-hidden
      />
      <div className="absolute inset-0" onPointerDown={handleTap} role="presentation" />

      {/* outer wrapper owns the CTA rail so the stage's overflow never clips it */}
      <div className="relative h-full max-h-[900px] w-full max-w-[560px] max-sm:max-w-none">
        {/* ── the stage ── */}
        <div className="flex h-full w-full flex-col overflow-hidden rounded-3xl border border-border bg-card/30 max-sm:rounded-none max-sm:border-0">
          {/* identity */}
          <div className="flex items-center gap-3 p-4 pb-2">
            <Link href={`/product/${project.id}/details`} className="shrink-0" aria-label={`${project.name} details`}>
              <Logo
                projectId={project.id}
                icon={project.icon}
                alt={`${project.name} logo`}
                className="size-14"
                iconClassName="text-5xl"
              />
            </Link>
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="mb-1">
                <RankBadge rank={project.rank} house={project.house} />
              </div>
              <Link
                href={`/product/${project.id}/details`}
                className="truncate text-2xl font-black uppercase tracking-tighter hover:underline hover:decoration-primary/60"
              >
                {project.name}
              </Link>
              <a
                href={`/r/${project.id}`}
                target="_blank"
                rel="noopener nofollow sponsored"
                onClick={() => onEngage(project.id, 1, "link")}
                className="truncate text-xs font-bold text-muted-foreground hover:text-foreground"
              >
                {project.domain}
              </a>
            </div>
          </div>

          {/* money + score */}
          <div className="flex items-baseline gap-3 px-4 pb-2">
            <span className="text-glow text-3xl font-black tabular-nums leading-none text-primary">
              <CountUp value={usd} format={(n) => n.toLocaleString("en-US")} />
            </span>
            <span className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">
              pumped · score <CountUp value={score} />{" "}
              <span
                className="font-bold normal-case tracking-normal"
                title="rank rises with pumps"
              >
                (paid)
              </span>
            </span>
          </div>

          {/* stats tiles */}
          <div className="grid grid-cols-3 gap-1.5 px-3">
            {tiles.map(({ Icon, label, value }) => (
              <div
                key={label}
                className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-border bg-background/30 px-1 py-2"
              >
                <Icon className="mb-0.5 size-3.5 text-muted-foreground" aria-hidden />
                <div className="text-sm font-black tabular-nums leading-tight">
                  <CountUp value={value} />
                </div>
                <div className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">{label}</div>
              </div>
            ))}
          </div>

          {/* last pumper — in flow, between the stats tiles and the chart */}
          {project.lastDonor && (
            <div className="mx-3 mt-2 flex items-center gap-2 rounded-xl border border-border bg-background/40 px-2.5 py-1.5 text-[10px] font-bold">
              <TierGlyph tier={(project.lastDonor.tier as TierKey) || "spice"} aria-hidden className="size-3.5 shrink-0" />
              <span className="truncate text-muted-foreground">
                last pumper <span className="text-foreground">{project.lastDonor.display}</span> dropped $
                {((project.lastDonor.amountCents ?? 0) / 100).toLocaleString("en-US")}
              </span>
              <span className="ml-auto shrink-0 text-muted-foreground">
                {receiptHref("vote", project.lastDonor?.rid) ? (
                  <Link
                    href={receiptHref("vote", project.lastDonor?.rid)!}
                    className="underline-offset-2 hover:text-primary hover:underline"
                  >
                    <TimeStamp ts={project.lastDonor.ts ?? Date.now()} kind="both" />
                  </Link>
                ) : (
                  <TimeStamp ts={project.lastDonor.ts ?? Date.now()} kind="both" />
                )}
              </span>
            </div>
          )}

          {/* chart fills the remainder */}
          <div className="min-h-0 flex-1 p-3 pt-2">
            {active ? (
              <Candles
                projectId={project.id}
                metric="ppc"
                tf={tf}
                yHeadroom={3}
                tfs={TFS}
                onTfChange={setTf}
                title={project.name}
                value={(usd / Math.max(project.clicks, 1)).toFixed(2)}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-[9px] font-black uppercase tracking-widest text-muted-foreground">
                scroll to me for the chart
              </div>
            )}
          </div>

          {/* timeframe selector */}
          <div className="glass mx-auto mb-2 mt-1 flex w-fit shrink-0 rounded-full border p-0.5">
            {TFS.map(([label, val]) => (
              <button
                key={val}
                onClick={() => setTf(val)}
                className={cn(
                  "rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-wider transition-colors",
                  tf === val ? "bg-primary text-black" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* TikTok action rail — hugs the stage column's right edge (desktop;
            mobile gets the bottom action bar instead) */}
        <div className="absolute -right-16 bottom-24 z-[300] hidden flex-col items-center gap-4 lg:flex">
          {!declined && (
          <div className="flex flex-col items-center gap-1">
            <Button
              onClick={() => {
                onEngage(project.id, 1, "pump");
                onPump(project);
              }}
              className="pump-pulse flex size-14 items-center justify-center rounded-full border-2 border-primary bg-primary p-0 text-2xl text-black hover:bg-primary/90 max-sm:size-12"
              aria-label={`pump ${project.name} up the board`}
            >
              <Banknote aria-hidden className="size-6" />
            </Button>
            <span className="text-[10px] font-black tabular-nums text-foreground/90 drop-shadow-md">{fmt(project.votes)}</span>
          </div>
          )}
          {!declined && (
          <div className="flex flex-col items-center gap-1">
            <button
              onPointerDown={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const parent = e.currentTarget.closest("section")!.getBoundingClientRect();
                const x = ((rect.left + rect.width / 2 - parent.left) / parent.width) * 100;
                const y = ((rect.top + rect.height / 2 - parent.top) / parent.height) * 100;
                onSpark(project, x, y, false);
              }}
              onClick={() => setChokeOpen(true)}
              className="flex size-14 items-center justify-center rounded-full border-2 border-hot bg-hot text-black transition-transform duration-75 hover:bg-hot/90 active:scale-90 max-sm:size-12"
              aria-label={`choke ${project.name} — drain its power`}
            >
              <Hand className="size-6" aria-hidden />
            </button>
            <span className="text-[10px] font-black tabular-nums text-foreground/90 drop-shadow-md">{fmt(project.clicks)}</span>
          </div>
          )}
          <div className="flex flex-col items-center gap-1">
            <button
              onClick={() => setShareOpen(true)}
              className="glass flex size-14 items-center justify-center rounded-full border-2 border-primary bg-primary/15 text-primary transition-transform duration-75 hover:bg-primary/25 active:scale-90 max-sm:size-12"
              aria-label={`share ${project.name}`}
            >
              <Share2 className="size-6" aria-hidden />
            </button>
          </div>
        </div>
      </div>

      {shareOpen && <ShareSheet project={project} onClose={() => setShareOpen(false)} />}
      <ChokeModal project={project} open={chokeOpen} onOpenChange={setChokeOpen} onEngage={onEngage} />
    </section>
  );
}
