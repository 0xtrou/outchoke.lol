"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const MAX_MSG_LEN = 160;

/**
 * Required-message input + AI randomize button shared by GiftBar (pump) and
 * ChokeModal (choke); kind selects the /api/messages quote pool.
 */
export function MessageField({
  kind,
  value,
  onChange,
  label,
  placeholder,
}: {
  kind: "pump" | "choke";
  value: string;
  onChange: (v: string) => void;
  label: string;
  placeholder: string;
}) {
  const [pool, setPool] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const used = useRef<Set<string>>(new Set());

  const refill = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/messages?kind=${kind}`, { cache: "no-store" });
      const data = (await res.json()) as { messages?: string[] };
      const msgs = (data.messages ?? []).filter(Boolean);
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

  function shuffle() {
    const fresh = pool.filter((m) => !used.current.has(m));
    if (!fresh.length) {
      void refill().then((list) => {
        const usable = list.filter((m) => !used.current.has(m));
        if (usable.length) {
          const pick = usable[Math.floor(Math.random() * usable.length)];
          used.current.add(pick);
          onChange(pick.slice(0, MAX_MSG_LEN));
        }
      });
      return;
    }
    const pick = fresh[Math.floor(Math.random() * fresh.length)];
    used.current.add(pick);
    onChange(pick.slice(0, MAX_MSG_LEN));
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={`msg-${kind}`} className="text-xs text-muted-foreground">
          {label}
        </Label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={shuffle}
          disabled={loading}
          className="h-7 shrink-0 rounded-lg px-2 text-[10px] font-black uppercase tracking-widest"
          aria-label="randomize message"
        >
          {loading ? <Loader2 className="size-3 animate-spin" /> : <Sparkles className="size-3" />}
          randomize
        </Button>
      </div>
      <Input
        id={`msg-${kind}`}
        value={value}
        onChange={(e) => onChange(e.target.value.slice(0, MAX_MSG_LEN))}
        placeholder={placeholder}
        maxLength={MAX_MSG_LEN}
        required
        className="h-11 rounded-xl border-border/60 bg-card/60 focus-visible:ring-primary/50"
      />
      <p className="text-right text-[10px] tabular-nums text-muted-foreground">
        {value.length}/{MAX_MSG_LEN}
      </p>
    </div>
  );
}
