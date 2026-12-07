"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BASE_PATH } from "@/lib/base-path";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

interface PoolItem {
  id: number;
  text: string;
}

/** Parent-facing pick: a deck quote or an explicit no-quote decision. */
export type QuotePick = { promptId: number; text: string } | "none";

/**
 * Pool-only quote picker shared by PumpSheet (pump) and ChokeModal (choke).
 * No freeform input exists: users shuffle pre-moderated quotes off the lore
 * deck or opt out entirely; the parent receives the pick and submits the id.
 * The server re-resolves text from the id, so client text is display-only.
 */
export function MessageField({
  kind,
  onChange,
  label,
}: {
  kind: "pump" | "choke";
  onChange: (v: QuotePick) => void;
  label: string;
}) {
  const [pool, setPool] = useState<PoolItem[]>([]);
  const [current, setCurrent] = useState<PoolItem | null>(null);
  const [none, setNone] = useState(false);
  const [loading, setLoading] = useState(false);
  const used = useRef<Set<number>>(new Set());

  const refill = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${BASE_PATH}/api/messages?kind=${kind}`, { cache: "no-store" });
      const data = (await res.json()) as { messages?: PoolItem[] };
      const msgs = (data.messages ?? []).filter((m) => m && Number.isInteger(m.id) && m.text);
      setPool(msgs);
      return msgs;
    } catch {
      return [];
    } finally {
      setLoading(false);
    }
  }, [kind]);

  useEffect(() => {
    void refill();
  }, [refill]);

  const shuffle = useCallback(() => {
    setNone(false);
    const pickFrom = (list: PoolItem[]) => {
      const fresh = list.filter((m) => !used.current.has(m.id));
      if (!fresh.length) return false;
      const item = fresh[Math.floor(Math.random() * fresh.length)];
      used.current.add(item.id);
      setCurrent(item);
      onChange({ promptId: item.id, text: item.text });
      return true;
    };
    if (pickFrom(pool)) return;
    void refill().then((list) => {
      used.current.clear();
      if (!pickFrom(list)) setCurrent(null);
    });
  }, [pool, refill, onChange]);

  const goBare = useCallback(() => {
    if (none) return;
    setNone(true);
    setCurrent(null);
    onChange("none");
  }, [none, onChange]);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={`msg-${kind}`} className="text-xs text-muted-foreground">
          {label}
        </Label>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={shuffle}
            disabled={loading}
            className={`h-7 rounded-lg px-2 text-[10px] font-black uppercase tracking-widest ${!none ? "border-primary/50 text-primary" : ""}`}
            aria-label="randomize quote"
          >
            {loading ? <Loader2 className="size-3 animate-spin" /> : <Sparkles className="size-3" />}
            randomize
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={goBare}
            className={`h-7 rounded-lg px-2 text-[10px] font-black uppercase tracking-widest ${none ? "border-primary/50 text-primary" : ""}`}
            aria-label="submit without a quote"
            aria-pressed={none}
          >
            no quote
          </Button>
        </div>
      </div>
      {!none ? (
        <button
          type="button"
          id={`msg-${kind}`}
          onClick={shuffle}
          aria-live="polite"
          className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-border/60 bg-card/60 px-3 py-2 text-left text-sm ${
            current ? "font-semibold" : "text-muted-foreground/70 italic"
          }`}
        >
          <span className="line-clamp-2">
            {current ? current.text : "tap for a quote off the lore deck — no typing, all vibes"}
          </span>
          {current && (
            <span aria-hidden className="shrink-0 text-[10px] uppercase tracking-widest text-primary/70">
              deck
            </span>
          )}
        </button>
      ) : (
        <button
          type="button"
          id={`msg-${kind}`}
          onClick={shuffle}
          aria-live="polite"
          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-dashed border-border bg-transparent px-3 py-2 text-left text-sm text-muted-foreground italic"
        >
          <span className="line-clamp-2">riding bare — this receipt ships without a quote</span>
          <span aria-hidden className="shrink-0 text-[10px] uppercase tracking-widest text-muted-foreground/70">
            bare
          </span>
        </button>
      )}
    </div>
  );
}
