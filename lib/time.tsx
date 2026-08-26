"use client";

import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { useEffect, useState } from "react";

dayjs.extend(relativeTime);

export type ReceiptKind = "vote" | "choke";

/** URL segment: internal 'vote' renders as pump forever. */
export function receiptHref(kind: ReceiptKind | string | undefined, rid?: number): string | null {
  if (!rid || (kind !== "vote" && kind !== "choke")) return null;
  return `/receipts/${kind === "vote" ? "pump" : "choke"}/${rid}`;
}

export function timeAgo(ts: number | string | Date): string {
  return dayjs(ts).fromNow();
}

export function timeFull(ts: number | string | Date): string {
  return dayjs(ts).format("MMM D, YYYY HH:mm");
}

/**
 * Hydration-safe: first paint shows the deterministic full timestamp,
 * then swaps to the live delta after mount (suppressHydrationWarning
 * covers the intentional mismatch window).
 */
export function TimeStamp({
  ts,
  kind = "ago",
  className,
}: {
  ts: number | string | Date;
  kind?: "ago" | "full" | "both";
  className?: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const full = timeFull(ts);
  if (kind === "full") {
    return (
      <span className={className} suppressHydrationWarning>
        {full}
      </span>
    );
  }
  return (
    <span className={className} title={kind === "both" ? full : undefined} suppressHydrationWarning>
      {mounted ? timeAgo(ts) : full}
    </span>
  );
}
