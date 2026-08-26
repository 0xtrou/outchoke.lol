"use client";

import { cn } from "@/lib/utils";

export interface TickerEntry {
  id: string;
  text: string;
  hot?: boolean;
  projectId?: string; // makes the ticker entry link to the product's details
  silent?: boolean; // history replay: render without the slide-in animation
}

/**
 * TikTok-live activity chrome. Mobile: a single latest-record pill pinned
 * right under the top ticker row. sm+: the two-row chat column near the
 * viewport's bottom edge (safe-area aware) — desktop layout untouched.
 */
export function ActivityTicker({ entries }: { entries: TickerEntry[] }) {
  // live-worker batches and the history replay can deliver the same event id;
  // dupe keys make React keep phantom rows past the cap — dedupe before slicing.
  const visible = [...new Map(entries.map((e) => [e.id, e])).values()];
  const latest = visible[0];
  const rest = visible.slice(0, 2);
  return (
    <>
      {/* mobile: one latest record under the top nav */}
      {latest && (
        <div
          className="pointer-events-none fixed left-3 z-40 flex w-[min(78vw,340px)] sm:hidden"
          style={{ top: "calc(env(safe-area-inset-top) + 2rem)" }}
          aria-live="polite"
        >
          <div
            key={latest.id}
            className={cn(
              !latest.silent && "ticker-in",
              "glass w-fit max-w-full truncate rounded-full border px-3 py-1 text-[11px] font-semibold",
              latest.hot ? "border-primary/50 text-primary" : "border-border/60 text-foreground/95"
            )}
          >
            {latest.text}
          </div>
        </div>
      )}

      {/* sm+: two-row chat column, bottom-left */}
      <div
        className="pointer-events-none fixed bottom-28 left-5 z-40 hidden w-[min(78vw,340px)] flex-col-reverse justify-end gap-1.5 lg:left-[15.5rem] sm:flex"
        aria-live="polite"
      >
        {rest.map((e) => (
          <div
            key={e.id}
            className={cn(
              !e.silent && "ticker-in",
              "glass w-fit max-w-full truncate rounded-full border px-3 py-1.5 text-xs font-semibold",
              e.hot ? "border-primary/50 text-primary" : "border-border/60 text-foreground/95"
            )}
          >
            {e.text}
          </div>
        ))}
      </div>
    </>
  );
}
