"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ExternalLink, Gift, Search, Zap } from "lucide-react";
import { CountUp } from "@/components/CountUp";
import { Logo } from "@/components/Logo";
import type { RankedProject } from "@/lib/types";
import { cn } from "@/lib/utils";

/** OUTCHOKE INDEX — aggregate $-per-choke across every project on the board. */
const IndexPanel = memo(function IndexPanel({ projects }: { projects: RankedProject[] }) {
  const totalCents = projects.reduce((a, p) => a + p.usdCents, 0);
  const totalChokes = projects.reduce((a, p) => a + p.clicks, 0);
  const totalVotes = projects.reduce((a, p) => a + p.votes, 0);
  const ppc = totalCents / Math.max(totalChokes, 1) / 100;
  return (
    <div className="mb-2 shrink-0 rounded-2xl border border-primary/30 bg-primary/5 px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
          📈 outchoke index — system $ per choke
        </span>
        <div className="flex items-center gap-2 text-[10px] font-black tabular-nums">
          <span className="text-primary">${ppc.toFixed(2)}</span>
          <span className="text-muted-foreground">
            · ${(totalCents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })} total
          </span>
          {/* same search palette the navbar opens */}
          <button
            onClick={() => window.dispatchEvent(new Event("outchoke-open-search"))}
            className="glass flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-black uppercase tracking-widest text-muted-foreground transition-colors hover:text-foreground"
            aria-label="search the board"
          >
            <Search className="size-3" />
            search
          </button>
        </div>
      </div>
      <span className="mt-0.5 block text-[9px] font-bold tabular-nums text-muted-foreground">
        {totalVotes.toLocaleString("en-US")} pumps ·{" "}
        <Zap className="inline size-2 text-hot" aria-hidden />{" "}
        {totalChokes.toLocaleString("en-US")} chokes across the wave
      </span>
    </div>
  );
});

interface LeaderboardProps {
  projects: RankedProject[];
  onPump?: (p: RankedProject) => void;
  compact?: boolean; // right-rail panel on desktop
}

const PER_PAGE = 6;

/** Rows per page grow with the viewport — the panel is viewport-fit, so a
 * big monitor fits (and should show) far more ranks than a phone. */
function usePerPage(): number {
  const [n, setN] = useState(PER_PAGE);
  useEffect(() => {
    const calc = () => {
      const h = window.innerHeight;
      setN(h >= 1200 ? 14 : h >= 1000 ? 10 : h >= 800 ? 8 : PER_PAGE);
    };
    calc();
    window.addEventListener("resize", calc);
    return () => window.removeEventListener("resize", calc);
  }, []);
  return n;
}

function zoneBadge(rank: number, total: number): string {
  if (rank === 1) return "🏆 the final boss";
  if (rank === 2) return "🥈 forever second";
  if (rank === 3) return "🥉 bronze curve";
  if (rank <= 8) return "📈 mid curve";
  if (rank === total) return "🪦 last spot";
  return "💀 ngmi zone";
}

interface RowProps {
  p: RankedProject;
  leaderCents: number;
  total: number;
  onPump?: (p: RankedProject) => void;
  registerRow: (id: string, el: HTMLElement | null) => void;
}

/**
 * Memoized FLIP row: App keeps unchanged projects referentially stable, so a
 * vote only re-renders the row it changed (plus rows whose rank moved).
 */
const LeaderboardRow = memo(function LeaderboardRow({
  p,
  leaderCents,
  total,
  onPump,
  registerRow,
}: RowProps) {
  const pct = Math.max(3, Math.round((p.usdCents / Math.max(leaderCents, 1)) * 100));
  const gap = (leaderCents - p.usdCents) / 100;
  return (
    <li
      ref={(el) => registerRow(p.id, el)}
      className="relative shrink-0 overflow-hidden rounded-xl border bg-card/70 backdrop-blur-sm transition-colors hover:border-muted-foreground/40"
    >
      <div
        className="absolute inset-y-0 left-0 bg-primary/10 transition-[width] duration-700 ease-out"
        style={{ width: `${pct}%` }}
        aria-hidden
      />
      <div className="relative flex items-center gap-2.5 p-2.5 sm:p-3">
        <div className="w-7 shrink-0 text-center text-sm font-black tabular-nums">
          #{p.rank}
        </div>
        <div className="min-w-0 flex-1">
          <Link
            href={`/product/${p.id}/details`}
            className="flex min-w-0 items-center gap-1.5"
            aria-label={`${p.name} details and stats`}
          >
            <Logo
              projectId={p.id}
              emoji={p.emoji}
              alt={`${p.name} logo`}
              className="shrink-0"
              style={{ width: 20, height: 20 }}
              emojiClassName="text-xs leading-none"
            />
            <span className="truncate text-[13px] font-black uppercase tracking-tight hover:text-primary">
              {p.name}
            </span>
            {p.house && (
              <span className="shrink-0 text-[8px] font-black uppercase text-hot">house</span>
            )}
          </Link>
          <div className="flex flex-wrap items-center gap-x-1.5 text-[9px] font-bold text-muted-foreground">
            <a
              href={`/r/${p.id}`}
              target="_blank"
              rel="noopener nofollow sponsored"
              className="inline-flex items-center gap-0.5 hover:text-foreground"
            >
              {p.domain}
              <ExternalLink className="size-2.5" aria-hidden />
            </a>
            <span className="rounded-full border border-border/60 px-1.5 py-px">
              {zoneBadge(p.rank, total)}
            </span>
            {(p.refCents ?? 0) > 0 && (
              <span className="rounded-full border border-primary/40 px-1.5 py-px text-primary">
                🤝 ${((p.refCents ?? 0) / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })} referred
              </span>
            )}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-sm font-black tabular-nums text-primary">
            <CountUp value={p.usdCents / 100} format={(n) => `$${n.toLocaleString("en-US")}`} />
          </div>
          <div className="text-[9px] font-bold text-muted-foreground tabular-nums">
            {p.votes}p · <Zap className="inline size-2 text-hot" aria-hidden />{" "}
            {p.clicks.toLocaleString("en-US")}
            {gap > 0 && ` · -$${gap.toLocaleString("en-US", { maximumFractionDigits: 0 })}`}
          </div>
        </div>
        {onPump && (
          <button
            onClick={() => onPump(p)}
            className="shrink-0 rounded-full bg-primary p-2 text-black transition-transform active:scale-90"
            aria-label={`pump ${p.name}`}
          >
            <Gift className="size-3.5" strokeWidth={2.5} />
          </button>
        )}
      </div>
    </li>
  );
});

function Podium({ projects, onPump }: { projects: RankedProject[]; onPump?: (p: RankedProject) => void }) {
  const [first, second, third] = projects;
  if (!first) return null;
  const cols: Array<{ p?: RankedProject; height: string; medal: string; label: string }> = [
    { p: second, height: "h-12 sm:h-16", medal: "🥈", label: "2" },
    { p: first, height: "h-16 sm:h-24", medal: "👑", label: "1" },
    { p: third, height: "h-10 sm:h-14", medal: "🥉", label: "3" },
  ];
  return (
    <div className="mb-2 flex shrink-0 items-end justify-center gap-2">
      {cols.map(({ p, height, medal, label }, i) =>
        p ? (
          onPump ? (
            <button
              key={p.id}
              onClick={() => onPump(p)}
              className="group flex w-1/3 max-w-36 flex-col items-center"
              aria-label={`pump ${p.name}`}
            >
            <span className={cn("mb-0.5", label === "1" ? "text-xl" : "text-base")} aria-hidden>
              {medal}
            </span>
            <span className="mb-0.5 block transition-transform group-active:scale-75">
              <Logo
                projectId={p.id}
                emoji={p.emoji}
                alt={`${p.name} logo`}
                className={cn("h-9 w-9", label === "1" && "sm:h-11 sm:w-11")}
                emojiClassName="text-2xl leading-none"
              />
            </span>
            <span className="mb-0.5 max-w-full truncate text-[11px] font-black uppercase tracking-tight">
              {p.name}
            </span>
            <span className="mb-1 text-[11px] font-black tabular-nums text-primary">
              <CountUp value={p.usdCents / 100} format={(n) => `$${n.toLocaleString("en-US")}`} />
            </span>
            <div
              className={cn(
                "flex w-full items-start justify-center rounded-t-xl border-x-2 border-t-2 pt-0.5 text-[9px] font-black text-muted-foreground",
                height,
                label === "1" ? "border-primary/70 bg-primary/15" : "border-border bg-muted/40"
              )}
            >
              #{label}
            </div>
            </button>
          ) : (
            <div
              key={p.id}
              className="group flex w-1/3 max-w-36 flex-col items-center"
            >
              <span className={cn("mb-0.5", label === "1" ? "text-xl" : "text-base")} aria-hidden>
                {medal}
              </span>
              <span className="mb-0.5 block">
                <Logo
                  projectId={p.id}
                  emoji={p.emoji}
                  alt={`${p.name} logo`}
                  className={cn("h-9 w-9", label === "1" && "sm:h-11 sm:w-11")}
                  emojiClassName="text-2xl leading-none"
                />
              </span>
              <span className="mb-0.5 max-w-full truncate text-[11px] font-black uppercase tracking-tight">
                {p.name}
              </span>
              <span className="mb-1 text-[11px] font-black tabular-nums text-primary">
                <CountUp value={p.usdCents / 100} format={(n) => `$${n.toLocaleString("en-US")}`} />
              </span>
              <div
                className={cn(
                  "flex w-full items-start justify-center rounded-t-xl border-x-2 border-t-2 pt-0.5 text-[9px] font-black text-muted-foreground",
                  height,
                  label === "1" ? "border-primary/70 bg-primary/15" : "border-border bg-muted/40"
                )}
              >
                #{label}
              </div>
            </div>
          )
        ) : (
          <div key={`empty-${i}`} className="w-1/3 max-w-36" />
        )
      )}
    </div>
  );
}

/**
 * THE RANKS — viewport-fit panel: podium up top, compact paginated rows
 * below. The page never scrolls; only the row list scrolls if a tiny
 * viewport demands it.
 */
export function Leaderboard({ projects, onPump, compact }: LeaderboardProps) {
  const [page, setPage] = useState(0);
  const rowRefs = useRef(new Map<string, HTMLElement>());
  const posRef = useRef(new Map<string, number>());

  // Stable ref-collector so memoized rows don't re-render for a new callback.
  const registerRow = useCallback((id: string, el: HTMLElement | null) => {
    if (el) rowRefs.current.set(id, el);
    else rowRefs.current.delete(id);
  }, []);

  const perPage = usePerPage();
  const rest = useMemo(() => projects.slice(3), [projects]);
  const pages = Math.max(1, Math.ceil(rest.length / perPage));
  const safePage = Math.min(page, pages - 1);
  const pageRows = useMemo(
    () => rest.slice(safePage * perPage, safePage * perPage + perPage),
    [rest, safePage, perPage]
  );

  useLayoutEffect(() => {
    const prev = posRef.current;
    const next = new Map<string, number>();
    rowRefs.current.forEach((el, id) => next.set(id, el.getBoundingClientRect().top));
    rowRefs.current.forEach((el, id) => {
      const before = prev.get(id);
      const after = next.get(id);
      if (before === undefined || after === undefined || before === after) return;
      el.style.transition = "none";
      el.style.transform = `translateY(${before - after}px)`;
      requestAnimationFrame(() => {
        el.style.transition = "transform 550ms cubic-bezier(0.16, 1, 0.3, 1)";
        el.style.transform = "";
      });
    });
    posRef.current = next;
  }, [pageRows]);

  const leaderCents = projects[0]?.usdCents ?? 1;

  return (
    <div className={cn("flex h-full min-h-0 flex-col overflow-hidden", compact && "rounded-3xl border border-border/60 bg-card/40 p-3")}>
      <h2 className={cn("shrink-0 text-center font-black uppercase tracking-tighter", compact ? "mt-2 text-xl" : "mt-3 text-3xl sm:text-4xl")}>
        the ranks 🏆
      </h2>
      <p className="mb-2 shrink-0 text-center text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
        {projects.length} degens on the board
      </p>

      <Podium projects={projects} onPump={onPump} />

      <IndexPanel projects={projects} />

      <ol className="min-h-0 flex-1 space-y-2 overflow-y-auto no-scrollbar py-1">
        {pageRows.map((p) => (
          <LeaderboardRow
            key={p.id}
            p={p}
            leaderCents={leaderCents}
            total={projects.length}
            onPump={onPump}
            registerRow={registerRow}
          />
        ))}
      </ol>

      {pages > 1 && (
        <div className="mt-2 flex shrink-0 items-center justify-center gap-1.5 pb-1">
          <button
            onClick={() => setPage((v) => Math.max(0, v - 1))}
            disabled={safePage === 0}
            className="glass flex size-8 items-center justify-center rounded-full border disabled:opacity-30"
            aria-label="previous page"
          >
            <ChevronLeft className="size-4" />
          </button>
          {Array.from({ length: pages }).map((_, i) => (
            <button
              key={i}
              onClick={() => setPage(i)}
              className={cn(
                "size-8 rounded-full border text-[11px] font-black tabular-nums transition-colors",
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
            className="glass flex size-8 items-center justify-center rounded-full border disabled:opacity-30"
            aria-label="next page"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      )}

      <p className="shrink-0 pb-1 pt-1.5 text-center text-[9px] leading-relaxed text-muted-foreground">
        ranks = total usd pumped. the house starts at $69.42 — dethrone it.
      </p>
    </div>
  );
}
