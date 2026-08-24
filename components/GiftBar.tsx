"use client";

import { useState } from "react";
import { Loader2, Check, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { TIERS } from "@/lib/tiers";
import type { Project, TierKey } from "@/lib/types";
import { blip, buzz } from "@/lib/sfx";
import { cn } from "@/lib/utils";

interface GiftBarProps {
  project: Project | null;
  clientId: string;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}

/** What each tier buys — fun outside, dead clear inside. */
const TIER_PERKS: Record<TierKey, string> = {
  spice: "+$1 to the total · 🌶️ sparks on stream",
  fire: "+$3 to the total · 🔥 fire burst",
  ice: "+$10 to the total · 💎 diamond rain",
  moon: "+$25 to the total · 🚀 rocket + screen shake",
  king: "+$100 to the total · 👑 gold storm + flash",
  whale: "+$500 to the total · 🐋 full whale takeover",
};

/**
 * The pump panel. Opened straight from a slide's PUMP button (no floating
 * trigger). Prices live in server config — the client only sends {tier}.
 */
export function GiftBar({ project, clientId, onOpenChange, open }: GiftBarProps) {
  const [selected, setSelected] = useState<TierKey>("fire");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const tier = TIERS.find((t) => t.key === selected)!;

  async function send() {
    if (!project || loading) return;
    setLoading(true);
    blip();
    buzz(30);
    let ref = "";
    try {
      ref = localStorage.getItem("outdoor-ref") ?? "";
    } catch {
      /* private mode */
    }
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: project.id, tier: selected, name, clientId, ref }),
      });
      const data = (await res.json()) as { url?: string; error?: string; demo?: boolean };
      if (!res.ok || !data.url) {
        throw new Error(data.error ?? "checkout failed");
      }
      if (data.demo) toast.info("DEMO MODE — simulating payment…");
      onOpenChange(false);
      try {
        localStorage.setItem("outdoor-last-vote", project.id);
      } catch {
        /* private mode */
      }
      window.location.href = data.url;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "checkout failed. try again.");
      setLoading(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-3xl px-7 pb-safe pt-4 sm:px-10 max-h-[92dvh] overflow-y-auto no-scrollbar">
        <SheetHeader className="pb-0 text-left">
          <SheetTitle className="text-lg font-black tracking-tighter uppercase">
            pump{" "}
            <span className="text-primary">
              {project?.emoji} {project?.name ?? "it"}
            </span>
          </SheetTitle>
        </SheetHeader>

        <div className="space-y-4 px-1">
          {/* tier cards */}
          <div className="grid grid-cols-3 gap-2">
            {TIERS.map((t) => {
              const isSel = selected === t.key;
              return (
                <button
                  key={t.key}
                  onClick={() => {
                    setSelected(t.key);
                    blip([520], 0.08, 0.04);
                  }}
                  className={cn(
                    "relative flex flex-col items-center gap-0.5 rounded-2xl border-2 p-2.5 pt-3 transition-all active:scale-95",
                    isSel
                      ? "border-primary bg-primary/15 scale-[1.04] shadow-[0_0_24px_-6px_var(--color-primary)]"
                      : "border-border hover:border-muted-foreground/40"
                  )}
                  aria-pressed={isSel}
                >
                  {isSel && (
                    <span className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-black">
                      <Check className="size-3" strokeWidth={3.5} />
                    </span>
                  )}
                  <span className="text-3xl leading-none transition-transform group-active:scale-90" aria-hidden>
                    {t.emoji}
                  </span>
                  <span className="text-[10px] font-black tracking-wider">{t.label}</span>
                  <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-black tabular-nums text-primary">
                    ${t.amount}
                  </span>
                </button>
              );
            })}
          </div>

          {/* exactly what you get — no surprises, no fine print games */}
          <div className="rounded-2xl border border-border/60 bg-card/50 p-3.5">
            <p className="mb-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              exactly what u get for ${tier.amount}
            </p>
            <ul className="space-y-1.5 text-xs font-semibold">
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 size-3.5 shrink-0 text-primary" strokeWidth={3} />
                +${tier.amount} added to {project?.name ?? "the project"}&apos;s public total & rank — instantly, live for everyone
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 size-3.5 shrink-0 text-primary" strokeWidth={3} />
                {TIER_PERKS[selected]}
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 size-3.5 shrink-0 text-primary" strokeWidth={3} />
                ur handle (optional, below) shown on the live feed + ticker
              </li>
              <li className="flex items-start gap-2">
                <X className="mt-0.5 size-3.5 shrink-0 text-hot" strokeWidth={3} />
                nothing else. no equity, no tokens, no refunds. it&apos;s a donation to a leaderboard.
              </li>
            </ul>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="voter-name" className="text-xs text-muted-foreground">
              ur handle (optional — shows on the live feed)
            </Label>
            <Input
              id="voter-name"
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 20))}
              placeholder="anon"
              className="h-10 rounded-xl"
              maxLength={20}
            />
          </div>

          <Button
            onClick={send}
            disabled={loading || !project}
            className="h-13 w-full rounded-2xl bg-gradient-to-r from-primary to-hot text-lg font-black tracking-tight uppercase py-3.5"
            size="lg"
          >
            {loading ? (
              <Loader2 className="size-5 animate-spin" />
            ) : (
              <>
                send {tier.emoji} ${tier.amount} {tier.label} →
              </>
            )}
          </Button>
          <p className="text-center text-[10px] leading-snug text-muted-foreground">
            one-time payment via polar. no subscriptions. 18+.{" "}
            <a href="/terms" className="underline hover:text-foreground">terms</a> ·{" "}
            <a href="/privacy" className="underline hover:text-foreground">privacy</a> ·{" "}
            <a href="/disclaimer" className="underline hover:text-foreground">disclaimer</a>
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
