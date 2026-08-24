"use client";

import { cn } from "@/lib/utils";

export interface TickerEntry {
  id: string;
  text: string;
  hot?: boolean;
  projectId?: string; // makes the ticker entry link to the product's details
}

/**
 * TikTok-live comment column: latest money & hype moves slide in from the
 * bottom-left, old ones fade out.
 */
export function ActivityTicker({ entries }: { entries: TickerEntry[] }) {
  const visible = entries.slice(0, 4);
  return (
    <div
      className="pointer-events-none fixed bottom-24 left-3 z-40 flex w-[min(78vw,340px)] flex-col justify-end gap-1.5 sm:bottom-28 sm:left-5"
      aria-live="polite"
    >
      {visible.map((e) => (
        <div
          key={e.id}
          className={cn(
            "ticker-in glass w-fit max-w-full truncate rounded-full border px-3 py-1.5 text-xs font-semibold",
            e.hot ? "border-primary/50 text-primary" : "border-border/60 text-foreground/90"
          )}
        >
          {e.text}
        </div>
      ))}
    </div>
  );
}
