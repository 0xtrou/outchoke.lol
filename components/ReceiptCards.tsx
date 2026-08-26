"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { TIERS } from "@/lib/tiers";
import { TimeStamp, receiptHref } from "@/lib/time";

interface HistoryRow {
  rid?: number;
  kind: "vote" | "choke";
  ts: number;
  handle: string;
  donor: string;
  dkey: string;
  tier: string;
  amountCents: number;
  msg?: string;
  twHandle?: string;
}

export interface ReceiptCardData {
  rid?: number;
  kind: "vote" | "choke" | "pump";
  ts: number;
  handle: string;
  donor: string;
  dkey: string;
  tier: string;
  amountCents: number;
  msg?: string;
  twHandle?: string;
}

/**
 * Product-review-style card for one pump/choke receipt: quoted message as
 * the hero, identity + tier badge + delta underneath, linked to the public
 * receipt page when a rid exists. Cards without a message render a fallback
 * quote so the grid never shows holes.
 */
export function ReceiptCard({ r }: { r: ReceiptCardData }) {
  const kind = r.kind === "vote" ? "vote" : r.kind === "choke" ? "choke" : "vote";
  const tier = TIERS.find((t) => t.key === r.tier);
  const isPump = kind === "vote";
  const href = receiptHref(kind, r.rid);
  const name = r.twHandle ? `@${r.twHandle}` : r.handle || r.donor || "anon";

  return (
    <figure
      className={cn(
        "flex h-full flex-col gap-3 rounded-2xl border-2 p-4",
        isPump ? "border-primary/30 bg-primary/5" : "border-hot/25 bg-hot/5"
      )}
    >
      <blockquote className="flex-1 text-sm font-bold leading-snug">
        “{r.msg || (isPump ? "money talks." : "hands were thrown.")}”
      </blockquote>

      <figcaption className="flex items-center gap-2.5">
        <span
          aria-hidden
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-full border text-sm",
            isPump ? "border-primary/40 bg-primary/10" : "border-hot/40 bg-hot/10"
          )}
        >
          {isPump ? (tier?.emoji ?? "💸") : "🫳"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-black">
            {href ? (
              <Link href={href} className="underline-offset-2 hover:text-primary hover:underline">
                {name}
              </Link>
            ) : (
              name
            )}
          </span>
          <span className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground">
            {isPump ? (
              <>
                pumped ${(r.amountCents / 100).toLocaleString("en-US")}
                {tier ? ` · ${tier.label}` : ""}
              </>
            ) : (
              "choked it"
            )}
            {" · "}
            <TimeStamp ts={r.ts} kind="ago" />
          </span>
        </span>
      </figcaption>
    </figure>
  );
}

/** Live grid of receipt cards for a project. */
export function ReceiptWall({
  projectId,
  limit = 6,
  className,
}: {
  projectId: string;
  limit?: number;
  className?: string;
}) {
  const [rows, setRows] = useState<ReceiptCardData[]>([]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/project-history?project=${encodeURIComponent(projectId)}&page=1&per=${limit}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = (await res.json()) as { rows?: HistoryRow[] };
      setRows((data.rows ?? []).slice(0, limit));
    } catch {
      /* keep last slice */
    }
  }, [projectId, limit]);

  useEffect(() => {
    load();
    const t = setInterval(load, 20_000);
    return () => clearInterval(t);
  }, [load]);

  if (!rows.length) return null;

  return (
    <div className={cn("grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3", className)}>
      {rows.map((r) => (
        <ReceiptCard key={r.rid ?? `${r.kind}-${r.ts}`} r={r} />
      ))}
    </div>
  );
}
