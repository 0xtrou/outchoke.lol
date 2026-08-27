"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { RankedProject } from "@/lib/types";
import type { TickerEntry } from "@/components/ActivityTicker";
import { receiptHref } from "@/lib/time";
import { fmtInt, toPower } from "@/lib/power";

/**
 * Top glass strip — the full marquee (rank items + activity roll) on every
 * screen size. Touch has no hover: the strip freezes briefly on touchstart
 * so links are tappable, then rolls again.
 */
export function Ticker({ board, activity }: { board: RankedProject[]; activity: TickerEntry[] }) {
  const items = useMemo(() => {
    const ranks = board.map((p) => ({
      id: `r-${p.id}-${p.usdCents}-${p.rank}`,
      label: `#${p.rank} ${p.name}`,
      amount: fmtInt(toPower(p.usdCents)),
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

  return (
    <>
      {/* one marquee at every width — mobile runs the same roll as desktop;
          touch just freezes it briefly so links stay tappable */}
      <div
        className="ticker-host glass pointer-events-none fixed inset-x-0 top-0 z-[55] flex h-7 items-center overflow-hidden border-b border-border/40"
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
