/**
 * ChartDisclaimer — the single, canonical notice stamped over every chart
 * surface (inline slide chart, native fullscreen, iOS overlay portal).
 * Formal register by design; wording mirrors the /disclaimer page.
 * One source of truth: edit here, every surface updates.
 */
export const CHART_DISCLAIMER =
  "Decorative and informational display only. Provided “as is”, without warranty of accuracy or fitness for any purpose. Does not constitute financial, investment, or trading advice, nor an offer, solicitation, or recommendation to buy, sell, or transact in any asset, in any jurisdiction.";

/** Pointer-transparent overlay so chart pan/zoom gestures pass through. */
export function ChartDisclaimer({ className = "" }: { className?: string }) {
  return (
    <div className={`pointer-events-none absolute z-[6] select-none ${className}`} role="note">
      <p className="max-w-[85%] text-left text-[9px] leading-snug text-muted-foreground">{CHART_DISCLAIMER}</p>
    </div>
  );
}
