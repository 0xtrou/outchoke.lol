"use client";

import { memo, useRef, useState } from "react";
import { Share2 } from "lucide-react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { ShareSheet } from "@/components/ShareSheet";
import { ChokeModal } from "@/components/ChokeModal";
import { Logo } from "@/components/Logo";
import { ExternalLink, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
  project: RankedProject;
  active: boolean;
  onPump: (project: RankedProject) => void;
  onSpark: (project: RankedProject, x: number, y: number, doubleTap: boolean) => void;
  onEngage: (projectId: string, delta?: number) => void;
}

const MEDALS = ["🥇", "🥈", "🥉"];
const TFS: Array<[string, number]> = [
  ["1M", 60],
  ["15M", 900],
  ["1H", 3600],
  ["1D", 86400],
];

export const ProjectSlide = memo(function ProjectSlide({
  project,
  active,
  onPump,
  onSpark,
  onEngage,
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

      <div className="relative flex w-full max-w-md flex-col items-center gap-1 pointer-events-none [&_*]:pointer-events-auto">
        <Badge
          variant="outline"
          className={cn(
            "mb-1 gap-1 rounded-full px-3 py-1 text-xs font-black uppercase tracking-widest",
            project.rank === 1
              ? "border-primary/70 bg-primary/15 text-primary"
              : "border-border/60"
          )}
        >
          {MEDALS[project.rank - 1] ?? null}#{project.rank}
          {project.house ? <span className="text-hot">· the house</span> : null}
        </Badge>

        {/* the card itself is a link to the project's own page */}
        <Link
          href={`/product/${project.id}/details`}
          className="group flex flex-col items-center"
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
              className="h-[clamp(3.2rem,10vh,6rem)] w-[clamp(3.2rem,10vh,6rem)]"
              emojiClassName="text-[clamp(3.2rem,10vh,6rem)]"
            />
          </span>
          <span className="text-[clamp(2rem,6.5vh,4rem)] font-black uppercase leading-none tracking-tighter group-hover:underline group-hover:decoration-primary/60 group-hover:underline-offset-8">
            {project.name}
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <a
            href={`https://${project.domain}`}
            target="_blank"
            rel="noopener"
            onClick={() => {
              fetch("/api/metric", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ projectId: project.id, kind: "link" }),
                keepalive: true,
              }).catch(() => {});
              onEngage(project.id);
            }}
            className="glass mt-1 inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold text-muted-foreground transition-colors hover:text-foreground"
          >
            {project.domain}
            <ExternalLink className="size-3" />
          </a>
        </div>

        <div className="mt-1 flex items-baseline gap-2.5">
          <div className="text-glow text-4xl font-black tabular-nums leading-none text-primary sm:text-5xl">
            <CountUp value={usd} format={(n) => `$${n.toLocaleString("en-US")}`} />
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-muted-foreground">
            <span>
              <CountUp value={project.votes} /> votes
            </span>
            <span aria-hidden>·</span>
            <span className="inline-flex items-center gap-1">
              <Zap className="size-3 text-hot" />
              <CountUp value={project.clicks} /> chokes
            </span>
          </div>
        </div>

        <div className="mt-0.5 flex items-center gap-2.5 text-[11px] font-bold text-muted-foreground tabular-nums">
          <span className="inline-flex items-center gap-1">
            👁 <CountUp value={project.views ?? 0} /> views
          </span>
          <span aria-hidden>·</span>
          <span className="inline-flex items-center gap-1">
            🫱 <CountUp value={project.engagements ?? 0} /> engagements
          </span>
        </div>

        {/* $ per choke — the efficiency chart. votes pump it up, chokes grind
            it down: real candles with real direction, straight under the hero.
            The house slide shows the system-wide index (it IS the system). */}
        <div className="mt-3 w-full">
          <div className="mb-1 flex items-center justify-between px-1">
            <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              {project.house ? "📈 outchoke index — system $ per choke" : "💸 $ per choke — efficiency"}
            </span>
            <span className="text-[10px] font-black tabular-nums text-primary">
              ${(usd / Math.max(project.clicks, 1)).toFixed(2)} now
            </span>
          </div>
          {/* Chart ratio: ~15% of viewport height, clamped — smaller card
              share, scales fluidly with every screen. Short screens shrink
              harder so hero + CTAs always fit. */}
          <div className="glass h-[clamp(130px,19vh,240px)] overflow-hidden rounded-2xl border [@media(max-height:700px)]:h-[clamp(96px,14vh,160px)]">
            {active ? (
              <Candles
                projectId={project.house ? "system" : project.id}
                metric="ppc"
                tf={tf}
                yHeadroom={3}
                tfs={TFS}
                onTfChange={setTf}
                title={project.house ? "OUTCHOKE INDEX" : `${project.emoji} ${project.name}`}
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

        <div className="mt-4 flex w-full max-w-xs items-stretch justify-center gap-2">
          <Button
            size="lg"
            onClick={() => {
              fetch("/api/metric", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ projectId: project.id, kind: "pump" }),
                keepalive: true,
              }).catch(() => {});
              onEngage(project.id);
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
            <span className="text-2xl leading-none" aria-hidden>
              🫳
            </span>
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
