"use client";

import { memo, useRef, useState } from "react";
import { Share2, Hand, Eye, Link2, Rocket, Gauge, Banknote, ArrowUpRight, ExternalLink, Search } from "lucide-react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { ShareSheet } from "@/components/ShareSheet";
import { ChokeModal } from "@/components/ChokeModal";
import { Logo } from "@/components/Logo";
import { RankBadge } from "@/components/RankBadge";
import { ProjectStage } from "@/components/ProjectStage";
import { Button } from "@/components/ui/button";
import { TIERS } from "@/lib/tiers";
import { CountUp } from "@/components/CountUp";
import type { RankedProject } from "@/lib/types";
import { cn } from "@/lib/utils";

// klinecharts (~100kB, x2 charts) only loads when a slide actually goes
// active — inactive slides render a placeholder instead.
const Candles = dynamic(() => import("@/components/Candles").then((m) => m.Candles), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-[10px] font-black uppercase tracking-widest text-muted-foreground">
      loading chart…
    </div>
  ),
});

interface ProjectSlideProps {
  immersive?: boolean;
  project: RankedProject;
  active: boolean;
  onPump: (project: RankedProject) => void;
  onSpark: (project: RankedProject, x: number, y: number, doubleTap: boolean) => void;
  onEngage: (projectId: string, delta?: number, kind?: "view" | "link" | "pump") => void;
}

const TFS: Array<[string, number]> = [
  ["1M", 60],
  ["15M", 900],
  ["1H", 3600],
  ["1D", 86400],
];

function timeAgo(ts: number): string {
  const secs = Math.max(1, Math.round((Date.now() - ts) / 1000));
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

export const ProjectSlide = memo(function ProjectSlide({
  project,
  active,
  onPump,
  onSpark,
  onEngage,
  immersive = false,
}: ProjectSlideProps) {
  const lastTapRef = useRef(0);
  const [tf, setTf] = useState(900);
  const [shareOpen, setShareOpen] = useState(false);
  const [chokeOpen, setChokeOpen] = useState(false);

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

  const usd = project.usdCents / 100;

  if (immersive) {
    return (
      <ProjectStage
        project={project}
        active={active}
        onPump={onPump}
        onSpark={onSpark}
        onEngage={onEngage}
      />
    );
  }

  return (
    <section
      className={cn(
        // Optical center on every screen: paddings scale with viewport
        // height (dvh), bottom slightly heavier to clear the ticker strip.
        "relative flex h-[100dvh] snap-start snap-always flex-col items-center justify-center overflow-hidden px-5 pb-[clamp(4.75rem,12dvh,7.5rem)] pt-[clamp(4.25rem,11dvh,7rem)] text-center",
        active ? "z-10" : "z-0"
      )}
      aria-label={project.name}
    >
      {/* ambient glow */}
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 size-[80vmin] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-25 blur-3xl"
        style={{ background: "radial-gradient(circle, var(--color-primary), transparent 60%)" }}
        aria-hidden
      />

      <div className="absolute inset-0 -z-0" onPointerDown={handleTap} role="presentation" />

      <div className="relative flex w-full max-w-md flex-col items-center gap-3 pointer-events-none [&_*]:pointer-events-auto">
        <RankBadge rank={project.rank} house={project.house} />
        <div className="flex w-full items-center gap-3">
          <Link
            href={`/product/${project.id}/details`}
            className="group shrink-0"
            aria-label={`${project.name} details and stats`}
          >
            <span
              className="floaty block drop-shadow-2xl transition-transform group-active:scale-95"
              aria-hidden={false}
            >
              <Logo
                projectId={project.id}
                emoji={project.emoji}
                alt={`${project.name} logo`}
                className="h-[clamp(3rem,9vh,6.5rem)] w-[clamp(3rem,9vh,6.5rem)]"
                emojiClassName="text-[clamp(3rem,9vh,6.5rem)]"
              />
            </span>
          </Link>

          <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
            <Link
              href={`/product/${project.id}/details`}
              aria-label={`${project.name} details and stats`}
              className="mx-auto max-w-full truncate text-[clamp(1.4rem,4.75vh,2.6rem)] font-black uppercase leading-none tracking-tighter hover:underline hover:decoration-primary/60 hover:underline-offset-8"
            >
              {project.name}
            </Link>
            <div className="flex max-w-full flex-wrap items-center gap-1.5">
              <a
                href={`/r/${project.id}`}
                target="_blank"
                rel="noopener nofollow sponsored"
                onClick={() => onEngage(project.id, 1, "link")}
                className="glass inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold text-muted-foreground transition-colors hover:text-foreground"
              >
                {project.domain}
                <ExternalLink className="size-3" />
              </a>
              <Link
                href={`/product/${project.id}/details`}
                className="glass inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold text-muted-foreground transition-colors hover:text-foreground"
                aria-label={`${project.name} details page`}
              >
                {project.id}/details
                <ArrowUpRight className="size-3" />
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-stretch gap-2">
          <div className="flex min-w-[118px] flex-col items-start justify-center gap-1 rounded-xl border border-border/60 bg-background/40 px-3 py-2">
            <Banknote className="size-3.5 text-muted-foreground" aria-hidden />
            <div className="text-glow text-3xl font-black tabular-nums leading-none text-primary">
              <CountUp value={usd} format={(n) => `$${n.toLocaleString("en-US")}`} />
            </div>
            <div className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">pumped</div>
          </div>
          <div className="grid flex-1 grid-cols-3 gap-1.5">
            {[
              { Icon: Rocket, label: "pumps", value: project.votes },
              { Icon: Hand, label: "chokes", value: project.clicks },
              { Icon: Eye, label: "views", value: project.views ?? 0 },
              { Icon: Link2, label: "links", value: project.linkClicks ?? 0 },
              { Icon: Search, label: "searches", value: project.searches ?? 0 },
              {
                Icon: Gauge,
                label: "score",
                value:
                  project.clicks * 3 +
                  (project.views ?? 0) +
                  (project.linkClicks ?? 0) +
                  (project.pumpOpens ?? 0),
              },
            ].map(({ Icon, label, value }) => (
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

        {project.lastDonor && (
          <div className={cn(
            "flex items-center gap-2 rounded-xl border border-border/60 bg-background/40 px-2.5 py-1.5 text-[10px] font-bold",
            immersive
              ? "absolute bottom-[clamp(1.25rem,4dvh,2.5rem)] left-4 z-30 max-w-[280px] backdrop-blur-md sm:left-6"
              : "mt-1.5"
          )}>
            <span className="text-sm leading-none">{TIERS.find((t) => t.key === project.lastDonor?.tier)?.emoji ?? "💸"}</span>
            <span className="truncate text-muted-foreground">
              last pumper{" "}
              <span className="text-foreground">{project.lastDonor.display}</span>{" "}
              dropped ${((project.lastDonor.amountCents ?? 0) / 100).toLocaleString("en-US")}
            </span>
            <span className="ml-auto shrink-0 text-muted-foreground">
              {timeAgo(project.lastDonor.ts)}
            </span>
          </div>
        )}

        {/* $ per choke — the efficiency chart. pumps push it up, chokes grind
            it down: real candles with real direction, straight under the hero.
            Always THIS project's own price history — no system aggregate. */}
        <div className="mt-7 w-full">
          <div className="mb-1 flex items-center justify-between px-1">
            <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              💸 $ per choke — efficiency
            </span>
            <span className="text-[10px] font-black tabular-nums text-primary">
              ${(usd / Math.max(project.clicks, 1)).toFixed(2)} now
            </span>
          </div>
          {/* Chart ratio: grows with the viewport — 130px floor keeps small
              screens sane, climbs to 32vh / 30rem on big monitors. Short
              screens shrink harder so hero + CTAs always fit. */}
          <div className="glass chart-feed-h overflow-hidden rounded-2xl border">
            {active ? (
              <Candles
                projectId={project.id}
                metric="ppc"
                tf={tf}
                yHeadroom={3}
                tfs={TFS}
                onTfChange={setTf}
                title={`${project.emoji} ${project.name}`}
                value={`$${(usd / Math.max(project.clicks, 1)).toFixed(2)}`}
              />
            ) : (
              <ChartPlaceholder />
            )}
          </div>
          <div className="glass mx-auto mt-1.5 flex w-fit rounded-full border p-0.5">
            {TFS.map(([label, val]) => (
              <button
                key={val}
                onClick={() => setTf(val)}
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-[10px] font-black tabular-nums transition-colors",
                  tf === val ? "bg-primary text-black" : "text-muted-foreground"
                )}
                aria-pressed={tf === val}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {!immersive && (
        <div className="mt-4 flex w-full max-w-xs items-stretch justify-center gap-2">
          <Button
            size="lg"
            onClick={() => {
              onEngage(project.id, 1, "pump");
              onPump(project);
            }}
            className="pump-pulse h-13 flex-1 rounded-full px-6 text-base font-black uppercase tracking-tight"
          >
            pump it 💸
          </Button>
          <button
            onPointerDown={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const parent = e.currentTarget.closest("section")!.getBoundingClientRect();
              const x = ((rect.left + rect.width / 2 - parent.left) / parent.width) * 100;
              const y = ((rect.top + rect.height / 2 - parent.top) / parent.height) * 100;
              onSpark(project, x, y, false);
            }}
            onClick={() => setChokeOpen(true)}
            className="glass flex w-16 flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-hot/60 bg-hot/15 transition-transform duration-75 active:scale-90"
            aria-label={`choke ${project.name} — push its price down`}
          >
            <Hand className="size-6 text-hot" aria-hidden />
            <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">
              choke
            </span>
          </button>
          <button
            onClick={() => setShareOpen(true)}
            className="glass flex w-16 flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-primary/50 bg-primary/10 transition-transform active:scale-90"
            aria-label={`share ${project.name}`}
          >
            <Share2 className="size-5 text-primary" />
            <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">
              share
            </span>
          </button>
        </div>
        )}

        {immersive && active && (
          <div className="fixed bottom-[clamp(5rem,13dvh,7.5rem)] right-3 z-40 flex flex-col items-center gap-4 sm:right-5 lg:right-8">
            <div className="flex flex-col items-center gap-1">
              <button
                onClick={() => {
                  onEngage(project.id, 1, "pump");
                  onPump(project);
                }}
                className="pump-pulse flex size-14 items-center justify-center rounded-full border-2 border-primary/50 bg-primary/15 shadow-lg shadow-primary/20 transition-transform active:scale-90"
                aria-label={`pump ${project.name}`}
              >
                <Rocket className="size-6 text-primary" aria-hidden />
              </button>
              <span className="text-[10px] font-black tabular-nums">
                <CountUp value={project.pumpOpens ?? 0} />
              </span>
              <span className="-mt-1 text-[8px] font-black uppercase tracking-widest text-muted-foreground">pump</span>
            </div>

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
                className="flex size-14 items-center justify-center rounded-full border-2 border-hot/60 bg-hot/15 shadow-lg shadow-hot/20 transition-transform active:scale-90"
                aria-label={`choke ${project.name} — push its price down`}
              >
                <Hand className="size-6 text-hot" aria-hidden />
              </button>
              <span className="text-[10px] font-black tabular-nums">
                <CountUp value={project.clicks} />
              </span>
              <span className="-mt-1 text-[8px] font-black uppercase tracking-widest text-muted-foreground">choke</span>
            </div>

            <div className="flex flex-col items-center gap-1">
              <button
                onClick={() => setShareOpen(true)}
                className="flex size-14 items-center justify-center rounded-full border border-border/60 bg-background/50 shadow-lg transition-transform active:scale-90"
                aria-label={`share ${project.name}`}
              >
                <Share2 className="size-5" aria-hidden />
              </button>
              <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">share</span>
            </div>
          </div>
        )}
      </div>

      {shareOpen && <ShareSheet project={project} onClose={() => setShareOpen(false)} />}
      <ChokeModal
        project={project}
        open={chokeOpen}
        onOpenChange={setChokeOpen}
        onEngage={onEngage}
      />
    </section>
  );
});

function ChartPlaceholder() {
  return (
    <div className="flex h-full items-center justify-center px-2 text-center text-[9px] font-black uppercase leading-relaxed tracking-widest text-muted-foreground">
      scroll to me for the chart 📈
    </div>
  );
}
