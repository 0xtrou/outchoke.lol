"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { RankedProject } from "@/lib/types";
import { TickerBubble, type TickerEntry } from "@/components/ActivityTicker";
import { cn } from "@/lib/utils";
import { receiptHref } from "@/lib/time";

/**
 * Top glass strip. Mobile (<sm): a single live activity record — the same
 * stream the desktop chat column drinks from, freshest entry only. sm+:
 * the full marquee (rank items + activity roll).
 */
export function Ticker({ board, activity }: { board: RankedProject[]; activity: TickerEntry[] }) {
  const items = useMemo(() => {
    const ranks = board.map((p) => ({
      id: `r-${p.id}-${p.usdCents}-${p.rank}`,
      label: `#${p.rank} ${p.name}`,
      amount: (p.usdCents / 100).toLocaleString("en-US"),
      projectId: p.id,
      receipt: null as string | null,
    }));
    const live = activity.slice(0, 8).map((a) => ({
      id: a.id,
      label: a.text,
      amount: null as string | null,
      projectId: a.projectId ?? null,
      receipt: receiptHref(a.receiptKind, a.rid),
    }));
    return [...ranks, ...live];
  }, [board, activity]);

  // Touch has no hover — freeze the strip briefly on touch so links are
  // tappable, then let it roll again.
  const [paused, setPaused] = useState(false);
  const resumeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onTouchStart = () => {
    setPaused(true);
    if (resumeTimer.current) clearTimeout(resumeTimer.current);
    resumeTimer.current = setTimeout(() => setPaused(false), 3000);
  };

  if (!items.length && !activity.length) return null;

  const latest = activity[0];

  return (
    <>
      {/* TikTok view (<sm): one live record in the strip — no marquee */}
      <div
        className="ticker-host glass pointer-events-none fixed inset-x-0 top-0 z-[55] flex h-7 items-center overflow-hidden border-b border-border/40 sm:hidden"
        aria-live="polite"
        aria-label="live activity"
      >
        {latest && (
          <div
            key={latest.id}
            className={cn(
              !latest.silent && "ticker-in",
              "flex w-full items-center truncate px-3 text-[11px] font-black uppercase tracking-wider",
              latest.hot ? "text-primary" : "text-foreground"
            )}
          >
            <TickerBubble e={latest} />
          </div>
        )}
      </div>

      {/* sm+ marquee */}
      <div
        className="ticker-host hidden align-items-center glass pointer-events-none fixed inset-x-0 top-0 z-[55] h-7 overflow-hidden border-b border-border/40 sm:flex"
        data-paused={paused}
        onTouchStart={onTouchStart}
        aria-label="live leaderboard ticker"
      >
      <div className="marquee flex w-max items-center gap-5 text-[11px] font-black uppercase tracking-wider">
        {[...items, ...items].map((it, i) => {
          // staggered wave so the strip breathes; activity items also pop in
          const delay = `${(i % 9) * 0.3}s`;
          const inner = (
            <>
              <span
                className={
                  it.amount
                    ? "tick-wave flex items-center gap-1 text-foreground"
                    : "tick-wave tick-pop flex items-center gap-1 text-foreground"
                }
                style={{ animationDelay: it.amount ? delay : undefined }}
              >
                {it.label}{" "}
                {it.amount ? (
                  <span className="tick-money text-primary text-glow" style={{ animationDelay: delay }}>
                    {it.amount}
                  </span>
                ) : null}
              </span>
              <span className="text-primary/80" aria-hidden>
                •
              </span>
            </>
          );
          return it.receipt ? (
            <Link
              key={`${it.id}-${i}`}
              href={it.receipt}
              className="pointer-events-auto flex items-center gap-5 whitespace-nowrap underline-offset-4 hover:underline"
              title="view receipt"
            >
              {inner}
            </Link>
          ) : it.projectId ? (
            <Link
              key={`${it.id}-${i}`}
              href={`/product/${it.projectId}/details`}
              className="pointer-events-auto flex items-center gap-5 whitespace-nowrap underline-offset-4 hover:underline"
            >
              {inner}
            </Link>
          ) : (
            <span key={`${it.id}-${i}`} className="flex items-center gap-5 whitespace-nowrap">
              {inner}
            </span>
          );
        })}
      </div>
      </div>
    </>
  );
}
