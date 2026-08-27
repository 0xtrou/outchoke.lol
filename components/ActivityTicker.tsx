"use client";

import Link from "next/link";
import { ReceiptText } from "lucide-react";
import { cn } from "@/lib/utils";
import { receiptHref } from "@/lib/time";
import { xAvatarSrc } from "@/lib/validate";
import type { IconToken } from "@/lib/icons";
import { IconGlyph } from "@/components/IconGlyph";

export interface TickerEntry {
  id: string;
  text: string;
  hot?: boolean;
  projectId?: string; // makes the ticker entry link to the product's details
  silent?: boolean; // history replay: render without the slide-in animation
  rid?: number; // public receipt id — links the bubble to /receipts/:kind/:rid
  receiptKind?: "vote" | "choke" | "submit";
  icon?: IconToken;
  avatar?: string; // X avatar, opt-in only
}

function BubbleBody({ e }: { e: TickerEntry }) {
  const href = e.projectId ? `/product/${e.projectId}/details` : undefined;
  const receipt = receiptHref(e.receiptKind, e.rid);
  const body = (
    <>
      {e.avatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={xAvatarSrc(e.avatar)} alt="" className="mr-1 inline size-3.5 rounded-full align-[-2px]" />
      ) : null}
      {e.icon ? <IconGlyph icon={e.icon} aria-hidden className="mr-1 inline size-3 align-[-1px]" /> : null}
      {e.text}
      {receipt ? <ReceiptText aria-hidden className="ml-1 inline size-3 opacity-60" /> : null}
    </>
  );
  if (receipt) {
    return (
      <Link
        href={receipt}
        className="pointer-events-auto block max-w-full truncate hover:opacity-80"
        title="view receipt"
      >
        {body}
      </Link>
    );
  }
  if (href) {
    return (
      <Link href={href} className="pointer-events-auto block max-w-full truncate">
        {body}
      </Link>
    );
  }
  return body;
}

/**
 * TikTok-live comment column. Mobile shows ONE latest record pinned under
 * the top strip; sm+ keeps a two-row chat column bottom-left (newest at the
 * BOTTOM, older pushed up). Entries with a receipt id deep-link to their
 * /receipts page; the rest fall back to the product's details.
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
            <BubbleBody e={latest} />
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
            <BubbleBody e={e} />
          </div>
        ))}
      </div>
    </>
  );
}
