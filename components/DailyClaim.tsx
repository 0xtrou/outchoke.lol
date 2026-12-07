"use client";

import { useCallback, useEffect, useState } from "react";
import { BASE_PATH } from "@/lib/base-path";
import { Gift, Loader2, Timer, Zap } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useSession } from "@/components/SessionProvider";
import { loginHref } from "@/components/SignInButton";
import { CLAIM_RESET_LABEL, DAILY_CLAIM_POWER, canClaimNow, fmtInt, fmtUntilReset } from "@/lib/power";
import { cn } from "@/lib/utils";

/** Minute-ticking clock, null until mounted (keeps SSR + hydration identical). */
function useNow(): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/**
 * Shared daily-claim state: today's free POWER, once per account per
 * Asia/Ho_Chi_Minh day. The POST is fail-closed server-side (unique per
 * account per day); this hook only mirrors it for the UI.
 */
export function useDailyClaim(onClaimed?: (granted: number) => void) {
  const { user, wallet, refreshWallet, patchWallet } = useSession();
  const [claiming, setClaiming] = useState(false);
  const now = useNow();
  const available = Boolean(user && wallet && canClaimNow(wallet.claimed, wallet.nextResetAt, now ?? 0));
  const claimedToday = Boolean(user && wallet && !available);
  const resetIn = now !== null && wallet ? fmtUntilReset(now) : null;

  const claim = useCallback(async () => {
    if (!user) {
      window.location.href = loginHref();
      return;
    }
    if (claiming) return;
    setClaiming(true);
    try {
      const res = await fetch(BASE_PATH + "/api/power/claim", { method: "POST" });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        alreadyClaimed?: boolean;
        granted?: number;
        power?: number | null;
        nextResetAt?: number;
        error?: string;
      } | null;
      if (data?.ok || data?.alreadyClaimed) {
        patchWallet((w) => ({
          power: typeof data.power === "number" ? data.power : (w?.power ?? 0),
          claimed: true,
          nextResetAt: data.nextResetAt ?? w?.nextResetAt ?? 0,
        }));
      }
      if (data?.ok) {
        toast.success(`+${fmtInt(data.granted ?? DAILY_CLAIM_POWER)} power landed`, {
          description: `next claim opens at ${CLAIM_RESET_LABEL}`,
        });
        onClaimed?.(data.granted ?? DAILY_CLAIM_POWER);
      } else if (data?.alreadyClaimed) {
        toast("already claimed today", { description: `fresh power at ${CLAIM_RESET_LABEL}` });
      } else {
        toast.error(data?.error ?? "claim failed. try again.");
        void refreshWallet();
      }
    } catch {
      toast.error("claim failed. try again.");
    } finally {
      setClaiming(false);
    }
  }, [user, claiming, patchWallet, refreshWallet, onClaimed]);

  return { user, wallet, available, claimedToday, claiming, claim, resetIn };
}

/** Sidebar / card call-to-action: "claim today's power" or the reset timer. */
export function DailyClaimButton({
  variant = "sidebar",
  onClaimed,
  className,
}: {
  variant?: "sidebar" | "chip" | "card";
  onClaimed?: (granted: number) => void;
  className?: string;
}) {
  const { user, wallet, available, claimedToday, claiming, claim, resetIn } = useDailyClaim(onClaimed);

  if (variant === "chip") {
    if (!user || !wallet) return null;
    return available ? (
      <Button
        size="sm"
        onClick={() => void claim()}
        disabled={claiming}
        className={cn("h-8 rounded-full bg-gradient-to-r from-primary to-hot px-3 text-[11px] font-black uppercase tracking-widest text-black", className)}
      >
        {claiming ? <Loader2 className="size-3 animate-spin" /> : `+${DAILY_CLAIM_POWER} today`}
      </Button>
    ) : (
      <span
        className={cn("inline-flex h-8 items-center gap-1 rounded-full border border-border/60 px-3 text-[10px] font-black uppercase tracking-widest text-muted-foreground", className)}
        title={`next free claim at ${CLAIM_RESET_LABEL}`}
      >
        <Timer className="size-3" aria-hidden />
        {resetIn ? `next in ${resetIn}` : "claimed"}
      </span>
    );
  }

  if (variant === "card") {
    return (
      <div className={cn("glass rounded-3xl border border-primary/40 p-6", className)}>
        <p className="text-[10px] font-black uppercase tracking-[0.28em] text-muted-foreground">free daily power</p>
        <h2 className="mt-1 text-2xl font-black uppercase tracking-tighter">
          {claimedToday ? (
            "claimed today"
          ) : (
            <>
              claim today&apos;s <span className="text-glow text-primary">{DAILY_CLAIM_POWER} POWER</span>
            </>
          )}
        </h2>
        <p className="mt-2 text-xs font-bold leading-relaxed text-muted-foreground">
          every account gets {DAILY_CLAIM_POWER} POWER once a day, free. resets at {CLAIM_RESET_LABEL} (Asia/Ho_Chi_Minh).
          unclaimed days don&apos;t stack — use it or lose it.
        </p>
        {claimedToday ? (
          <p className="mt-4 flex items-center gap-2 text-sm font-black uppercase tracking-wide text-muted-foreground">
            <Timer className="size-4" aria-hidden />
            {resetIn ? `next claim in ${resetIn}` : `next claim at ${CLAIM_RESET_LABEL}`}
          </p>
        ) : (
          <Button
            onClick={() => void claim()}
            disabled={claiming || (Boolean(user) && !wallet)}
            className="mt-4 h-12 w-full rounded-2xl bg-gradient-to-r from-primary to-hot text-sm font-black uppercase tracking-wide text-black sm:w-auto sm:px-8"
          >
            {claiming ? <Loader2 className="size-4 animate-spin" /> : user ? `Claim today's ${DAILY_CLAIM_POWER} POWER` : "Sign in to claim"}
          </Button>
        )}
      </div>
    );
  }

  // sidebar
  if (claimedToday) {
    return (
      <div
        className={cn("mt-3 flex w-full items-center gap-2.5 rounded-xl border border-border/60 bg-muted/30 px-3 py-3", className)}
        title={`next free claim at ${CLAIM_RESET_LABEL}`}
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted/50">
          <Timer className="size-4 text-muted-foreground" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[11px] font-black uppercase text-foreground">claimed today</span>
          <span className="block truncate text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
            {resetIn ? `next in ${resetIn}` : `resets ${CLAIM_RESET_LABEL}`}
          </span>
        </span>
      </div>
    );
  }
  return (
    <button
      onClick={() => void claim()}
      disabled={claiming}
      aria-label={`claim today's ${DAILY_CLAIM_POWER} power — free, once a day`}
      className={cn(
        "group mt-3 flex w-full cursor-pointer items-center gap-2.5 overflow-hidden rounded-xl border border-dashed border-primary/50 bg-primary/[0.07] px-3 py-3 text-left transition-colors hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-wait disabled:opacity-60",
        className
      )}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15">
        {claiming ? (
          <Loader2 className="size-4 animate-spin text-primary" aria-hidden />
        ) : (
          <Gift className="size-4 text-primary transition-transform duration-300 group-hover:-rotate-12 group-hover:scale-110" aria-hidden />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11px] font-black uppercase text-primary">
          {`claim ${DAILY_CLAIM_POWER} power`}
        </span>
        <span className="block truncate text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
          {user ? "free · today's drop" : "sign in · free daily"}
        </span>
      </span>
      <Zap className="size-3.5 shrink-0 animate-pulse text-primary/70" aria-hidden />
    </button>
  );
}
