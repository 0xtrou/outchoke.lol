import { Crown, Medal, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";

export const COURT_TITLES = ["the king", "the queen", "the knight"];

const RANK_STYLES = [
  "border-amber-500/60 bg-gradient-to-br from-amber-300/55 via-amber-500/30 to-amber-400/45 text-amber-800 [--medal-glow-color:rgba(217,119,6,0.35)] dark:border-amber-400/70 dark:bg-gradient-to-br dark:from-amber-400/55 dark:via-amber-600/30 dark:to-amber-300/45 dark:text-amber-200 dark:[--medal-glow-color:rgba(251,191,36,0.55)]",
  "border-slate-400/50 bg-gradient-to-br from-slate-300/60 via-slate-400/30 to-slate-200/45 text-slate-700 [--medal-glow-color:rgba(100,116,139,0.3)] dark:border-slate-300/60 dark:bg-gradient-to-br dark:from-slate-200/45 dark:via-slate-500/22 dark:to-slate-100/38 dark:text-slate-200 dark:[--medal-glow-color:rgba(203,213,225,0.4)]",
  "border-amber-700/50 bg-gradient-to-br from-orange-300/55 via-amber-700/25 to-orange-400/40 text-amber-900 [--medal-glow-color:rgba(154,52,18,0.3)] dark:border-orange-400/60 dark:bg-gradient-to-br dark:from-orange-500/48 dark:via-amber-800/24 dark:to-orange-400/40 dark:text-orange-300 dark:[--medal-glow-color:rgba(234,124,58,0.4)]",
];

/**
 * Podium badge for #1/#2/#3: metal gradients, shimmer sweep and a breathing
 * glow; crown (#1) also floats. Everyone else gets the plain outline chip.
 */
export function RankBadge({ rank, house }: { rank: number; house?: boolean }) {
  const podium = rank >= 1 && rank <= 3;
  const Icon = rank === 1 ? Crown : rank === 2 ? Trophy : Medal;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-black uppercase tracking-widest",
        podium ? cn("medal", RANK_STYLES[rank - 1]) : "border-border/60"
      )}
    >
      {podium ? <Icon aria-hidden className={cn("size-3.5", rank === 1 && "medal-crown")} /> : null}
      #{rank}
      {podium && (
        <span className="font-serif text-[13px] font-bold normal-case italic tracking-normal opacity-90">
          · {COURT_TITLES[rank - 1]}
        </span>
      )}
      {house ? <span className="text-hot">· the house</span> : null}
    </span>
  );
}
