import { cn } from "@/lib/utils";

const MEDALS = ["🥇", "🥈", "🥉"];

const COURT_TITLES = ["the king", "the queen", "the fool"];

const RANK_STYLES = [
  "border-amber-400/70 bg-gradient-to-br from-amber-400/55 via-amber-600/30 to-amber-300/45 text-amber-200 [--medal-glow-color:rgba(251,191,36,0.55)]",
  "border-slate-300/60 bg-gradient-to-br from-slate-200/45 via-slate-500/22 to-slate-100/38 text-slate-200 [--medal-glow-color:rgba(203,213,225,0.4)]",
  "border-orange-400/60 bg-gradient-to-br from-orange-500/48 via-amber-800/24 to-orange-400/40 text-orange-300 [--medal-glow-color:rgba(234,124,58,0.4)]",
];

/**
 * Podium badge for #1/#2/#3: metal gradients, shimmer sweep and a breathing
 * glow; crown (#1) also floats. Everyone else gets the plain outline chip.
 */
export function RankBadge({ rank, house }: { rank: number; house?: boolean }) {
  const podium = rank >= 1 && rank <= 3;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-black uppercase tracking-widest",
        podium ? cn("medal", RANK_STYLES[rank - 1]) : "border-border/60"
      )}
    >
      <span aria-hidden className={cn(podium && "drop-shadow-sm", rank === 1 && "medal-crown")}>
        {MEDALS[rank - 1] ?? ""}
      </span>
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
