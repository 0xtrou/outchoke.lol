"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export interface TickerEntry {
  id: string;
  text: string;
  hot?: boolean;
  projectId?: string; // makes the ticker entry link to the product's details
  silent?: boolean; // history replay: render without the slide-in animation
}

function useIsMobile() {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const on = () => setMobile(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return mobile;
}

/**
 * TikTok-live comment column: the newest move slides in at the BOTTOM and
 * older ones get pushed up (bottom-to-top flow, like chat). Mobile pins it
 * to the viewport's bottom edge (safe-area aware) with at most 2 rows;
 * desktop floats it higher on the left with 4.
 */
export function ActivityTicker({ entries }: { entries: TickerEntry[] }) {
  const mobile = useIsMobile();
  // live-worker batches and the history replay can deliver the same event id;
  // dupe keys make React keep phantom rows past the cap — dedupe before slicing.
  const visible = [...new Map(entries.map((e) => [e.id, e])).values()].slice(0, mobile ? 2 : 4);
  return (
    <div
      className="pointer-events-none fixed bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] left-3 z-40 flex w-[min(78vw,340px)] flex-col-reverse justify-end gap-1.5 sm:bottom-28 sm:left-5 lg:left-[15.5rem]"
      aria-live="polite"
    >
      {visible.map((e) => (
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
  );
}
