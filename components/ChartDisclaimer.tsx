/**
 * ChartDisclaimer — the single, canonical notice rendered UNDER every chart
 * surface (inline slide chart, native fullscreen, iOS overlay portal).
 * Formal register by design; wording mirrors the /disclaimer page.
 * One source of truth: edit here, every surface updates.
 */
export const CHART_DISCLAIMER =
  "Decorative and informational display only. Provided “as is”, without warranty of accuracy or fitness for any purpose. Does not constitute financial, investment, or trading advice, nor an offer, solicitation, or recommendation to buy, sell, or transact in any asset, in any jurisdiction.";

/** In-flow row below the chart host — reserves its own height, never covers bars. */
export function ChartDisclaimer({ className = "" }: { className?: string }) {
  return (
    <div className={`shrink-0 select-none ${className}`} role="note">
      <p className="text-left text-[9px] leading-snug text-muted-foreground">{CHART_DISCLAIMER}</p>
    </div>
  );
}
