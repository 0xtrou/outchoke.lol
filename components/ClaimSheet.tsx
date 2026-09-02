"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Gift, Loader2, PartyPopper, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TwitterButton } from "@/components/TwitterButton";
import { CountUp } from "@/components/CountUp";
import { useSession } from "@/components/SessionProvider";
import { SIGNUP_CLAIM_POWER, fmtInt } from "@/lib/power";
import { receiptHref } from "@/lib/time";

/** sessionStorage flag that survives the round-trip to x.com and back —
 *  the callback always lands on `/`, so the resume reader lives where the
 *  sidebar mounts (only one instance passes `resume`). */
const INTENT_KEY = "outchoke-claim-intent";

export function setClaimIntent() {
  try {
    sessionStorage.setItem(INTENT_KEY, "1");
  } catch {
    /* private mode — resume silently degrades to a normal sign-in */
  }
}

type Stage = "offer" | "claiming" | "success" | "dup";

interface ClaimResult {
  ok?: boolean;
  alreadyClaimed?: boolean;
  granted?: number;
  power?: number;
  rid?: number;
}

interface ClaimSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** fires after a successful grant so owners can refresh wallet UI */
  onClaimed?: (granted: number, balance: number) => void;
  /** this instance owns the post-login resume (mount at most one) */
  resume?: boolean;
}

/**
 * The welcome-grant sheet. Offer → X authorization (if needed) → premium
 * success confirm with the receipt link. The grant itself stays fail-closed
 * server-side (`grant_signup_power`) — this modal is UX only, same contract
 * as the choke modal mirrors.
 */
export function ClaimSheet({ open, onOpenChange, onClaimed, resume = false }: ClaimSheetProps) {
  const { user, refresh, patchWallet } = useSession();
  const [stage, setStage] = useState<Stage>("offer");
  const [result, setResult] = useState<ClaimResult | null>(null);
  const busy = stage === "claiming";
  const resumedRef = useRef(false);

  const claim = useCallback(async () => {
    setStage("claiming");
    try {
      const res = await fetch("/api/power/claim", { method: "POST" });
      const data = (await res.json().catch(() => null)) as ClaimResult | null;
      if (data?.ok) {
        setResult(data);
        setStage("success");
        // feed every listening surface (sidebar chip, gift sheet strip)
        patchWallet({ power: data.power ?? 0, claimed: true });
        onClaimed?.(data.granted ?? SIGNUP_CLAIM_POWER, data.power ?? 0);
        void refresh();
      } else if (data?.alreadyClaimed) {
        setStage("dup");
        void refresh();
      } else {
        toast.error("claim failed. try again.");
        setStage("offer");
      }
    } catch {
      toast.error("claim failed. try again.");
      setStage("offer");
    }
  }, [onClaimed, refresh, patchWallet]);

  // Post-login resume: the X callback lands on `/` with the intent flag set.
  // Claimed accounts and flagless loads never see the sheet.
  useEffect(() => {
    if (!resume || resumedRef.current) return;
    let flagged = false;
    try {
      flagged = sessionStorage.getItem(INTENT_KEY) === "1";
      if (flagged) sessionStorage.removeItem(INTENT_KEY);
    } catch {
      /* no storage — skip */
    }
    resumedRef.current = true;
    if (!flagged) return;
    let dead = false;
    (async () => {
      const u = await refresh();
      if (dead) return;
      if (u && !u.signupGrantClaimed) onOpenChange(true);
    })();
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resume]);

  // Fresh state each open; signed-in + unclaimed accounts skip straight to
  // the pour (the click already expressed intent).
  useEffect(() => {
    if (!open) return;
    let dead = false;
    (async () => {
      const u = await refresh();
      if (dead) return;
      if (u?.signupGrantClaimed) {
        setStage("dup");
      } else if (u) {
        void claim();
      } else {
        setStage("offer");
      }
    })();
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function authorize() {
    setClaimIntent();
    window.location.assign("/api/auth/login");
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="max-w-sm rounded-3xl border-primary/50 p-6">
        {stage === "claiming" ? (
          <div className="flex flex-col items-center gap-3 py-10" aria-live="polite">
            <span className="relative flex size-16 items-center justify-center">
              <span className="absolute inset-0 animate-ping rounded-full bg-primary/20" aria-hidden />
              <Gift className="size-7 text-primary" aria-hidden />
            </span>
            <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />
            <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">
              pouring your pack…
            </p>
          </div>
        ) : stage === "success" ? (
          <div className="flex flex-col items-center text-center">
            <span className="relative flex size-20 items-center justify-center rounded-full border-2 border-primary/60 bg-primary/15">
              <span className="absolute inset-0 animate-pump-pulse rounded-full bg-primary/10" aria-hidden />
              <PartyPopper className="size-8 text-primary" aria-hidden />
            </span>
            <DialogTitle className="mt-4 text-4xl font-black tabular-nums tracking-tighter text-glow text-primary">
              +<CountUp value={result?.granted ?? SIGNUP_CLAIM_POWER} format={fmtInt} />
            </DialogTitle>
            <DialogDescription className="mt-1 text-[11px] font-black uppercase tracking-widest text-muted-foreground">
              POWER landed in your credit balance
            </DialogDescription>
            <p className="mt-3 rounded-2xl border border-border/60 px-4 py-3 text-xs font-bold leading-relaxed">
              once per account, forever. spend it pumping the board — every pour
              mints a receipt.
            </p>
            <div className="mt-4 flex w-full items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              <Wallet className="size-3.5" aria-hidden />
              balance {fmtInt(result?.power ?? 0)} power
            </div>
            {result?.rid ? (
              <a
                href={receiptHref("grant", result.rid) ?? undefined}
                className="mt-2 text-[10px] font-black uppercase tracking-widest text-primary underline-offset-4 hover:underline"
              >
                view receipt #{result.rid}
              </a>
            ) : null}
            <Button
              onClick={() => onOpenChange(false)}
              className="mt-4 h-12 w-full rounded-2xl bg-gradient-to-r from-primary to-hot text-base font-black uppercase tracking-tight text-black"
            >
              sweet — pump something
            </Button>
          </div>
        ) : stage === "dup" ? (
          <div className="flex flex-col items-center text-center">
            <span className="flex size-16 items-center justify-center rounded-full border-2 border-border/60 bg-muted/30">
              <Wallet className="size-7 text-muted-foreground" aria-hidden />
            </span>
            <DialogTitle className="mt-4 text-xl font-black uppercase tracking-tighter">
              already in your credit balance
            </DialogTitle>
            <DialogDescription className="mt-2 text-xs font-bold leading-relaxed text-muted-foreground">
              the welcome pack is one per account — yours poured the day you
              claimed it. top up for more power.
            </DialogDescription>
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="mt-4 h-11 w-full rounded-2xl font-black uppercase"
            >
              got it
            </Button>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-xl font-black uppercase tracking-tighter">
                <Gift className="size-5 text-primary" aria-hidden /> claim {SIGNUP_CLAIM_POWER} power free
              </DialogTitle>
              <DialogDescription className="text-[11px] font-bold uppercase tracking-widest">
                one per account. no card, no catch, never expires.
              </DialogDescription>
            </DialogHeader>
            <div className="mt-2 space-y-3">
              <div className="rounded-2xl border border-border/60 p-4 text-center">
                <p className="text-3xl font-black tabular-nums tracking-tighter text-glow text-primary">
                  +{SIGNUP_CLAIM_POWER}
                </p>
                <p className="mt-1 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  power pours straight into your credit balance
                </p>
              </div>
              <TwitterButton label="authorize with x to claim" />
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => onOpenChange(false)}
                className="h-11 w-full rounded-2xl font-black uppercase"
              >
                nvm
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
