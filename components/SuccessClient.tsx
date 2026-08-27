"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Hand, ReceiptText, Snail, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EffectsLayer, type EffectsHandle } from "@/components/EffectsLayer";
import { useLive } from "@/hooks/useLive";
import { ProjectGlyph, TierGlyph } from "@/components/IconGlyph";
import type { ProjectIconKey } from "@/lib/icons";
import type { TierKey } from "@/lib/types";
import { blipBig, buzz } from "@/lib/sfx";
import type { LiveEvent } from "@/lib/types";
import { TimeStamp, receiptHref } from "@/lib/time";

/**
 * Post-checkout landing. The webhook credits the pump; confirmation comes
 * from TWO paths — the SSE feed (instant, matched by checkout ref or client
 * id) and a DB lookup poll (`credit_lookup`, authoritative). The displayed
 * amount ALWAYS comes from the ledger, never from the URL.
 */

const POLL_MS = 2500;

interface Credit {
  rid?: number;
  ts?: number;
  projectId: string;
  tier: string;
  amountCents: number;
  name: string;
}

export function SuccessClient() {
  const params = useSearchParams();
  const coRef = useRef(params.get("co") ?? "");
  const [status, setStatus] = useState<"counting" | "counted" | "slow">("counting");
  const [tier, setTier] = useState<TierKey>("spice");
  const [amount, setAmount] = useState<number | null>(null);
  const [votedFor, setVotedFor] = useState<{ id: string; name: string; icon: ProjectIconKey } | null>(null);
  const [receipt, setReceipt] = useState<{ rid?: number; ts?: number } | null>(null);
  const fxRef = useRef<EffectsHandle>(null);
  const clientIdRef = useRef("");
  const doneRef = useRef(false);

  const confirm = useCallback(
    (tier: string | undefined, cents: number, projectId?: string, meta?: { rid?: number; ts?: number }) => {
      if (doneRef.current) return;
      doneRef.current = true;
      setTier((tier as TierKey) || "spice");
      setAmount(cents / 100);
      if (projectId) setVotedFor({ id: projectId, name: projectId, icon: "package" });
      if (meta) setReceipt(meta);
      setStatus("counted");
      fxRef.current?.gift((tier as TierKey) || "fire");
      setTimeout(() => fxRef.current?.whale(), 900);
      blipBig();
      buzz([60, 80, 60, 80, 200]);
    },
    []
  );

  // Path A: instant SSE echo. Identity matchers must be NON-EMPTY on both
   // sides — an empty forClient once matched every pump in the feed and showed
  // strangers' amounts.
  const handleEvent = useCallback(
    (e: LiveEvent) => {
      if (doneRef.current || e.type !== "vote") return;
      const byCo = Boolean(coRef.current) && e.ref === coRef.current;
      const byClient = Boolean(clientIdRef.current) && e.forClient === clientIdRef.current;
      if (!byCo && !byClient) return;
      confirm(e.tier, e.amountCents ?? 0, e.projectId, { rid: e.rid, ts: e.ts });
    },
    [confirm]
  );

  const live = useLive(handleEvent);
  clientIdRef.current = live.clientId;

  // Resolve the pumped project's display info from the board snapshot.
  useEffect(() => {
    const id = votedFor?.id;
    if (!id || !live.snapshot) return;
    const p = live.snapshot.projects.find((x) => x.id === id);
    if (p) setVotedFor({ id, name: p.name, icon: p.icon });
  }, [votedFor?.id, live.snapshot]);

  // Path B: authoritative ledger poll. Covers credits that landed before the
  // page connected AND is the source of truth for the shown amount.
  useEffect(() => {
    if (!coRef.current) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(`/api/credit?co=${encodeURIComponent(coRef.current)}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as { credit: Credit | null };
        if (data.credit && !doneRef.current) {
          confirm(data.credit.tier, data.credit.amountCents, data.credit.projectId, {
            rid: data.credit.rid,
            ts: data.credit.ts,
          });
        }
      } catch {
        /* retry next tick */
      }
    };
    poll().then(() => {
      if (cancelled || doneRef.current) return;
      const timer = setInterval(async () => {
        if (cancelled || doneRef.current) {
          clearInterval(timer);
          return;
        }
        await poll();
      }, POLL_MS);
    });
    return () => {
      cancelled = true;
    };
  }, [confirm]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (!doneRef.current) setStatus("slow");
    }, 90_000);
    return () => clearTimeout(t);
  }, []);

  return (
    <main className="relative flex h-[100dvh] flex-col items-center justify-center gap-4 px-6 text-center lg:pl-60">
      {status === "counting" && (
        <>
          <ReceiptText className="floaty size-20" aria-hidden />
          <h1 className="text-3xl font-black uppercase tracking-tighter">
            counting ur bag<span className="animate-pulse">…</span>
          </h1>
          <p className="max-w-xs text-sm text-muted-foreground">
            this page updates itself the second ur pump hits the board.
          </p>
        </>
      )}

      {status === "counted" && (
        <>
          <TierGlyph tier={tier} aria-hidden className="size-20 text-primary" />
          <h1 className="text-glow text-4xl font-black uppercase tracking-tighter text-primary">
            it&apos;s on the board
          </h1>
          {votedFor && (
            <p className="flex items-center gap-2 text-lg font-black uppercase tracking-tight">
              <ProjectGlyph icon={votedFor.icon} aria-hidden className="size-6" />
              {votedFor.name}
            </p>
          )}
          {amount !== null && (
            <p className="text-lg font-black tabular-nums">
              ${amount.toLocaleString()} deployed. respect.
              {receipt?.ts ? (
                <span className="block text-xs font-bold text-muted-foreground">
                  credited <TimeStamp ts={receipt.ts} kind="both" />
                </span>
              ) : null}
            </p>
          )}
          {receiptHref("vote", receipt?.rid) && (
            <Button
              size="sm"
              variant="outline"
              className="rounded-full px-5 text-xs font-black uppercase tracking-widest"
              onClick={() =>
                (window.location.href = receiptHref("vote", receipt?.rid) as string)
              }
            >
              <ReceiptText aria-hidden className="size-4" /> view ur receipt
            </Button>
          )}
          <p className="max-w-xs text-sm text-muted-foreground">
            watch the effects pop on the feed. u just moved the number.
          </p>
        </>
      )}

      {status === "slow" && (
        <>
          <Snail className="size-20" aria-hidden />
          <h1 className="text-3xl font-black uppercase tracking-tighter">slow confirmation</h1>
          <p className="max-w-xs text-sm text-muted-foreground">
            payment providers get sleepy. ur pump credits the second the webhook lands — check the
            board.
          </p>
        </>
      )}

      {votedFor ? (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Button
            size="lg"
            className="rounded-full px-8 font-black uppercase"
            onClick={() => (window.location.href = `/p/${encodeURIComponent(votedFor.id)}`)}
          >
            <Hand aria-hidden className="size-4" /> back to {votedFor.name}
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
      ) : (
        <Button
          size="lg"
          className="mt-4 rounded-full px-8 font-black uppercase"
          onClick={() => (window.location.href = "/")}
        >
          <Hand aria-hidden className="size-4" /> back to the wave
        </Button>
      )}

      <p className="mt-6 text-[10px] leading-relaxed text-muted-foreground">
        what you paid for: the perk amount added to that project&apos;s public total &amp; rank,
        one live animation, and ur name on it only if u opted in — anon by default. nothing else.
        no refunds.{" "}
        <a href="/terms" className="underline hover:text-foreground">terms</a> ·{" "}
        <a href="/privacy" className="underline hover:text-foreground">privacy</a> ·{" "}
        <a href="/disclaimer" className="underline hover:text-foreground">disclaimer</a>
      </p>

      <EffectsLayer ref={fxRef} />
    </main>
  );
}
