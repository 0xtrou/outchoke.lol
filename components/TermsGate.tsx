"use client";

import { useEffect, useState } from "react";
import { Check, Lock, ScrollText, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export const TERMS_VERSION = "2026-08-27";
const KEY = "outchoke-terms-accepted";
// Declining is NOT version-scoped: a terms bump must not re-harass people
// who already said no. Decline = persistent read-only mode on this device.
const DECLINED_KEY = "outchoke-terms-declined";

export function termsAccepted(): boolean {
  try {
    return localStorage.getItem(KEY) === TERMS_VERSION;
  } catch {
    return true; // storage broken — don't brick the app
  }
}

/** Read-only flag: the user cancelled the gate — browsing keeps working,
 *  but pay/choke/submit actions and X sign-in stay hidden. */
export function termsDeclined(): boolean {
  try {
    return localStorage.getItem(DECLINED_KEY) === "1";
  } catch {
    return false; // storage broken — fail open to the normal flow
  }
}

/** Live view of the decline flag: reacts instantly when the gate fires.
 *  Shared by every component that hides money/identity surfaces for
 *  decliners. */
export function useTermsDeclined(): boolean {
  const [declined, setDeclined] = useState(false);
  useEffect(() => {
    setDeclined(termsDeclined());
    const onDeclined = () => setDeclined(true);
    const onAccepted = () => setDeclined(false);
    window.addEventListener("outchoke-terms-declined", onDeclined);
    window.addEventListener("outchoke-terms-accepted", onAccepted);
    return () => {
      window.removeEventListener("outchoke-terms-declined", onDeclined);
      window.removeEventListener("outchoke-terms-accepted", onAccepted);
    };
  }, []);
  return declined;
}

/**
 * First-load legal gate. The app stays mounted (SEO/SSR content intact);
 * accepting unlocks the full arena, declining keeps the app browsable in
 * read-only mode with pay/choke/submit and X sign-in hidden. No third path.
 */
export function TermsGate() {
  const [checked, setChecked] = useState(false);
  const [confirmOut, setConfirmOut] = useState(false);

  function accept() {
    if (!checked) return;
    try {
      localStorage.setItem(KEY, TERMS_VERSION);
    } catch {
      /* private mode — session-only gate */
    }
    window.dispatchEvent(new Event("outchoke-terms-accepted"));
  }

  function decline() {
    try {
      localStorage.setItem(DECLINED_KEY, "1");
    } catch {
      /* private mode — can't persist; nothing to block */
    }
    window.dispatchEvent(new Event("outchoke-terms-declined"));
  }

  return (
    <div
      className="fixed inset-0 z-[200] overflow-y-auto overscroll-contain bg-background/90 px-4 py-6 backdrop-blur-md sm:px-5"
      role="dialog"
      aria-modal="true"
      aria-label="terms confirmation"
    >
      <div className="glass mx-auto flex w-full max-w-md flex-col rounded-3xl border border-border/60 p-6 shadow-2xl sm:my-auto">
        <div className="text-center">
          <TriangleAlert aria-hidden className="mx-auto size-12 text-hot" />
          <h2 className="mt-2 text-xl font-black uppercase tracking-tighter">
            before u enter the arena
          </h2>
          <p className="mt-1 text-xs font-bold uppercase tracking-widest text-muted-foreground">
            read + confirm to continue
          </p>
        </div>

        <ul className="mt-5 space-y-2 text-sm">
          <li>
            <a
              href="/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-xl border border-border/60 px-3.5 py-2.5 font-bold hover:border-primary/60"
            >
              <ScrollText aria-hidden className="inline size-3.5" /> terms — pumps are donations. final. no refunds.
              <span aria-hidden>↗</span>
            </a>
          </li>
          <li>
            <a
              href="/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-xl border border-border/60 px-3.5 py-2.5 font-bold hover:border-primary/60"
            >
              <Lock aria-hidden className="inline size-3.5" /> privacy — what we collect and what we never do
              <span aria-hidden>↗</span>
            </a>
          </li>
          <li>
            <a
              href="/disclaimer"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-xl border border-border/60 px-3.5 py-2.5 font-bold hover:border-primary/60"
            >
              <TriangleAlert aria-hidden className="inline size-3.5" /> disclaimer — internet experiment, not trading, charts are toys
              <span aria-hidden>↗</span>
            </a>
          </li>
        </ul>

        <button
          onClick={() => setChecked((c) => !c)}
          className="mt-5 flex w-full items-center gap-3 rounded-xl border border-border/60 px-3.5 py-3 text-left text-sm font-bold"
          aria-pressed={checked}
        >
          <span
            className={`flex size-5 shrink-0 items-center justify-center rounded-md border-2 ${
              checked ? "border-primary bg-primary text-black" : "border-muted-foreground/50"
            }`}
            aria-hidden
          >
            {checked ? <Check aria-hidden className="size-3.5" strokeWidth={3} /> : ""}
          </span>
          i read + accept the terms of service, privacy policy &amp; disclaimer in
          full. i confirm i am 18 or older and legally eligible to use this
          platform. this is an internet experiment — the internet&apos;s leaderboard
          — not a trading platform. no financial decision is encouraged here.
          every dollar is a pump: a voluntary leaderboard donation — final,
          non-refundable. charts are decoration for fun. actions require signing
          in with x; what the public sees of my identity is my choice, anon by
          default. i spend responsibly and i am 100% financially responsible for
          my own actions.
        </button>

        <Button
          onClick={accept}
          disabled={!checked}
          className="mt-4 h-12 w-full rounded-2xl text-base font-black uppercase"
        >
          enter the arena
        </Button>

        <button
          onClick={() => (confirmOut ? decline() : setConfirmOut(true))}
          className="mt-3 w-full text-center text-xs font-bold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          {confirmOut
            ? "u sure? declining keeps the board readable but hides all pay, choke and sign-in actions on this device. click again to confirm."
            : "nah — just let me browse read-only"}
        </button>
      </div>
    </div>
  );
}
