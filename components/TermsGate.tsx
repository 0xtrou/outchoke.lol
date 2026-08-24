"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const TERMS_VERSION = "2026-08-24";
const KEY = "outdoor-terms-accepted";

export function termsAccepted(): boolean {
  try {
    return localStorage.getItem(KEY) === TERMS_VERSION;
  } catch {
    return true; // storage broken — don't brick the app
  }
}

/**
 * First-load legal gate. The app stays mounted (SEO/SSR content intact),
 * the overlay just blocks interaction until the user confirms. Re-arms
 * whenever the legal version bumps.
 */
export function TermsGate() {
  const [checked, setChecked] = useState(false);

  function accept() {
    if (!checked) return;
    try {
      localStorage.setItem(KEY, TERMS_VERSION);
    } catch {
      /* private mode — session-only gate */
    }
    window.dispatchEvent(new Event("outdoor-terms-accepted"));
  }

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-background/90 px-5 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="terms confirmation"
    >
      <div className="glass w-full max-w-md rounded-3xl border border-border/60 p-6 shadow-2xl">
        <div className="text-center">
          <div className="text-5xl" aria-hidden>
            ⚠️
          </div>
          <h2 className="mt-2 text-xl font-black uppercase tracking-tighter">
            before u enter the outdoors
          </h2>
          <p className="mt-1 text-xs font-bold uppercase tracking-widest text-muted-foreground">
            read + confirm to continue
          </p>
        </div>

        <ul className="mt-5 space-y-2 text-sm">
          <li>
            <Link
              href="/terms"
              target="_blank"
              className="flex items-center justify-between rounded-xl border border-border/60 px-3.5 py-2.5 font-bold hover:border-primary/60"
            >
              📜 terms — what a vote buys, no refunds
              <span aria-hidden>↗</span>
            </Link>
          </li>
          <li>
            <Link
              href="/privacy"
              target="_blank"
              className="flex items-center justify-between rounded-xl border border-border/60 px-3.5 py-2.5 font-bold hover:border-primary/60"
            >
              🔒 privacy — what we store (almost nothing)
              <span aria-hidden>↗</span>
            </Link>
          </li>
          <li>
            <Link
              href="/disclaimer"
              target="_blank"
              className="flex items-center justify-between rounded-xl border border-border/60 px-3.5 py-2.5 font-bold hover:border-primary/60"
            >
              ⚠️ disclaimer — experiment, 18+, no financial responsibility
              <span aria-hidden>↗</span>
            </Link>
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
            {checked ? "✓" : ""}
          </span>
          i read all three. i understand votes are donations — final, non-refundable,
          and i get exactly what the terms describe. nothing else.
        </button>

        <Button
          onClick={accept}
          disabled={!checked}
          className="mt-4 h-12 w-full rounded-2xl text-base font-black uppercase"
        >
          enter the outdoors ⛰️
        </Button>
      </div>
    </div>
  );
}
