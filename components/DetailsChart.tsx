"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { cn } from "@/lib/utils";

// klinecharts only loads when this island mounts on the details page.
const Candles = dynamic(() => import("@/components/Candles").then((m) => m.Candles), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-[10px] font-black uppercase tracking-widest text-muted-foreground">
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

/**
 * $/tap efficiency chart — TradingView-style full-bleed panel that breaks
 * out of the page's prose column (screen-wide, capped for huge monitors).
 */
export function DetailsChart({
  projectId,
  name,
  ppc,
  fill = false,
}: {
  projectId: string;
  name: string;
  ppc: string;
  fill?: boolean;
}) {
  const [tf, setTf] = useState(900);
  return (
    <div
      className={cn(
        "relative flex h-full w-full min-w-0 flex-col",
        fill ? "" : "chart-details-panel-h left-1/2 w-[min(96vw,1180px)] -translate-x-1/2"
      )}
    >
      {/* terminal header bar */}
      <div className="glass flex items-center justify-between gap-3 rounded-t-2xl border border-b-0 px-4 py-2">
        <div className="flex min-w-0 items-center gap-2 text-[11px] font-black uppercase tracking-widest">
          <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-primary" aria-hidden />
          <span className="truncate">
            OUTCHOKE:<span className="text-primary">{name}</span> · $/CHOKE
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm font-black tabular-nums text-primary">{ppc}</span>
          <div className="flex rounded-full border p-0.5">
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
      </div>
      <div className="glass min-h-0 flex-1 overflow-hidden rounded-b-2xl border">
        <Candles projectId={projectId} metric="ppc" tf={tf} tfs={TFS} onTfChange={setTf} title={name} value={ppc} yHeadroom={3} />
      </div>
    </div>
  );
}
