"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ReceiptText, Snail, Trophy, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EffectsLayer, type EffectsHandle } from "@/components/EffectsLayer";
import { fmtInt } from "@/lib/power";
import { blipBig, buzz } from "@/lib/sfx";
import { TimeStamp } from "@/lib/time";

/**
 * Post-checkout landing for POWER top-ups. Confirmation comes from an
 * authoritative ledger poll (`pack_lookup`), session-scoped — the displayed
 * grant ALWAYS comes from our ledger, never from the URL.
 */

const POLL_MS = 2500;

interface Grant {
  rid: number;
  power: number;
  paidCents: number;
  ts: number;
}

export function SuccessClient() {
  const params = useSearchParams();
  // MoonPay's redirect may arrive bare (no charge id on the URL), so the
  // checkout hand-off also stashes it in sessionStorage — param wins.
  const coRef = useRef(params.get("co") ?? sessionStorage.getItem("outchoke-last-topup") ?? "");
  const [status, setStatus] = useState<"counting" | "counted" | "slow">("counting");
  const [grant, setGrant] = useState<Grant | null>(null);
  const fxRef = useRef<EffectsHandle>(null);
  const forwardedRef = useRef(false);

  const confirm = useCallback((g: Grant | null) => {
    if (!g || forwardedRef.current) return;
    forwardedRef.current = true;
    setGrant(g);
    setStatus("counted");
    fxRef.current?.whale();
    blipBig();
    buzz([60, 80, 60, 80, 200]);
    // brief celebration beat before the receipt hand-off
    window.setTimeout(() => {
      window.location.href = `/console/receipt/${g.rid}`;
    }, 1800);
  }, []);

  useEffect(() => {
    if (!coRef.current) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(`/api/power/topup-lookup?co=${encodeURIComponent(coRef.current)}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as { pack: Grant | null };
        if (data.pack) confirm(data.pack);
      } catch {
        /* retry next tick */
      }
    };
    poll().then(() => {
      if (cancelled) return;
      const timer = setInterval(async () => {
        if (cancelled || status === "counted") {
          clearInterval(timer);
          return;
        }
        await poll();
      }, POLL_MS);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirm]);

  useEffect(() => {
    const t = setTimeout(() => {
      setStatus((s) => (s === "counting" ? "slow" : s));
    }, 90_000);
    return () => clearTimeout(t);
  }, []);

  return (
    <main className="relative flex h-[100dvh] flex-col items-center justify-center gap-4 px-6 text-center lg:pl-60">
      {status === "counting" && (
        <>
          <Zap className="floaty size-20 text-primary/70" aria-hidden />
          <h1 className="text-3xl font-black uppercase tracking-tighter">
            charging your power<span className="animate-pulse">…</span>
          </h1>
          <p className="max-w-xs text-sm text-muted-foreground">
            this page updates itself the second your top-up lands.
          </p>
        </>
      )}

      {status === "counted" && grant && (
        <>
          <h1 className="text-glow inline-flex items-center gap-3 text-4xl font-black uppercase tracking-tighter text-primary">
            <Zap className="size-9" aria-hidden /> +{fmtInt(grant.power)} power
          </h1>
          <p className="text-lg font-black tabular-nums">charged and ready. respect.</p>
          <div className="flex items-center gap-3">
            <TimeStamp ts={grant.ts} kind="both" />
          </div>
          <Button
            size="lg"
            variant="outline"
            className="rounded-full px-6 font-black uppercase"
            onClick={() => (window.location.href = "/console")}
          >
            <ReceiptText aria-hidden className="size-4" /> your credit balance history
          </Button>
          <p className="max-w-xs text-sm text-muted-foreground">
            now go dump it on something. you just refueled.
          </p>
        </>
      )}

      {status === "slow" && (
        <>
          <Snail className="size-20" aria-hidden />
          <h1 className="text-3xl font-black uppercase tracking-tighter">slow confirmation</h1>
          <p className="max-w-xs text-sm text-muted-foreground">
            payment confirmations get sleepy. your power lands the second the webhook hits — check{" "}
            <a href="/console" className="underline hover:text-foreground">your credit balance</a>.
          </p>
        </>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <Button
          size="lg"
          className="rounded-full px-8 font-black uppercase"
          onClick={() => (window.location.href = "/")}
        >
          back to the wave
        </Button>
        <Button
          size="lg"
          variant="outline"
          className="rounded-full px-6 font-black uppercase"
          onClick={() => (window.location.href = "/ranks")}
        >
          <Trophy aria-hidden className="size-4" /> the ranks
        </Button>
      </div>

      <p className="mt-6 max-w-md text-[10px] leading-relaxed text-muted-foreground">
        what you paid for: power credits added to your account, spendable only here.
        non-refundable, non-transferable, no cash-out. disputes void the remaining balance.{" "}
        <a href="/terms" className="underline hover:text-foreground">terms</a> ·{" "}
        <a href="/privacy" className="underline hover:text-foreground">privacy</a> ·{" "}
        <a href="/disclaimer" className="underline hover:text-foreground">disclaimer</a>
      </p>

      <EffectsLayer ref={fxRef} />
    </main>
  );
}
