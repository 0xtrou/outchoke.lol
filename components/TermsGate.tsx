"use client";

import { useEffect, useState } from "react";
import { BASE_PATH, withBase } from "@/lib/base-path";
import { Check, FileText, Lock, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export const TERMS_VERSION = "2026-12-06";
const KEY = "outchoke-terms-accepted";
// Declining IS version-scoped: a material terms bump deserves one re-surface
// even for prior decliners (Art.13 notice duty). Anti-nag spirit intact:
// same-version decliners are never re-harassed — only new versions knock once.
const DECLINED_KEY = "outchoke-terms-declined";

/** Best-effort server-side consent evidence. The device
 *  store above stays the UX truth; this ping is additive fire-and-forget and
 *  must never block or surface errors. */
function logConsent(declined: boolean): void {
  try {
    void fetch(BASE_PATH + "/api/consent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(declined ? { v: TERMS_VERSION, d: 1 } : { v: TERMS_VERSION }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* evidence only — silent by design */
  }
}

export function termsAccepted(): boolean {
  try {
    return localStorage.getItem(KEY) === TERMS_VERSION;
  } catch {
    return true; // storage broken — don't brick the app
  }
}

/** Read-only flag: the user cancelled the gate — browsing keeps working,
 *  but claim/pump/choke/submit actions and sign-in stay hidden. */
export function termsDeclined(): boolean {
  try {
    return localStorage.getItem(DECLINED_KEY) === TERMS_VERSION;
  } catch {
    return false; // storage broken — fail open to the normal flow
  }
}

/** Live view of the decline flag: reacts instantly when the gate fires.
 *  Shared by every component that hides action/identity surfaces for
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
 * read-only mode with claim/pump/choke/submit and sign-in hidden. No third path.
 */
export function TermsGate() {
  const [acceptedDocs, setAcceptedDocs] = useState(false);
  const [confirmedEligibility, setConfirmedEligibility] = useState(false);
  const canAccept = acceptedDocs && confirmedEligibility;
  const [confirmOut, setConfirmOut] = useState(false);

  function accept() {
    if (!canAccept) return;
    try {
      localStorage.setItem(KEY, TERMS_VERSION);
    } catch {
      /* private mode — session-only gate */
    }
    logConsent(false);
    window.dispatchEvent(new Event("outchoke-terms-accepted"));
  }

  function decline() {
    try {
      localStorage.setItem(DECLINED_KEY, TERMS_VERSION);
    } catch {
      /* private mode — can't persist; nothing to block */
    }
    logConsent(true);
    window.dispatchEvent(new Event("outchoke-terms-declined"));
  }

  return (
    <div
      className="fixed inset-0 z-[200] overflow-y-auto overscroll-contain bg-neutral-950/95 px-4 py-6 backdrop-blur-sm sm:px-5"
      role="dialog"
      aria-modal="true"
      aria-label="Legal consent"
    >
      <div className="mx-auto my-auto flex w-full max-w-lg flex-col rounded-xl border border-neutral-800 bg-[#0d0d11] shadow-2xl print:hidden">
        {/* header */}
        <header className="border-b border-neutral-800 px-7 pb-5 pt-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-neutral-500">
            Legal notice · Consent required
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-white">
            Before you continue
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-neutral-400">
            OUTCHOKE.LOL is an independent internet experiment created in the spirit
            of the satirical software wave begun by outbit.lol — not affiliated with
            it or any similar project. It offers a public entertainment board where
            community-submitted websites are ordered by free credit that signed-in visitors claim daily and direct at them.
            Review this notice and the three documents below before agreeing.
          </p>
        </header>

        <div className="space-y-5 px-7 py-6">
          {/* documents */}
          <section aria-label="Governing documents">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-neutral-500">
              Governing documents
            </p>
            <div className="divide-y divide-neutral-800 overflow-hidden rounded-lg border border-neutral-800">
              {[
                {
                  href: "/terms",
                  Icon: FileText,
                  name: "Terms of Service",
                  blurb: "The offer and its limits: credits, eligibility, finality, conduct, disputes.",
                },
                {
                  href: "/privacy",
                  Icon: Lock,
                  name: "Privacy Policy",
                  blurb: "Minimal processing at category level; what stays personal vs. what is public by design.",
                },
                {
                  href: "/disclaimer",
                  Icon: ShieldAlert,
                  name: "Disclaimer",
                  blurb: "Entertainment only — no financial product, no advice, your decision, your responsibility.",
                },
              ].map(({ href, Icon, name, blurb }) => (
                <a
                  key={href}
                  href={withBase(href)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-start gap-3 bg-neutral-900/40 px-4 py-3 transition-colors hover:bg-neutral-900"
                >
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border border-neutral-700 bg-neutral-900">
                    <Icon className="size-3.5 text-primary" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between text-sm font-semibold text-white">
                      {name}
                      <span className="text-xs font-medium text-neutral-500 transition-colors group-hover:text-primary" aria-hidden>
                        Read ↗
                      </span>
                    </span>
                    <span className="mt-0.5 block text-xs leading-snug text-neutral-400">{blurb}</span>
                  </span>
                </a>
              ))}
            </div>
          </section>

          {/* what this means */}
          <section>
            <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-neutral-500">
              What agreeing means
            </p>
            <ul className="space-y-1.5 text-xs leading-relaxed text-neutral-400">
              <li className="flex gap-2"><span className="text-neutral-600">—</span> Credit is a free, closed-loop entertainment facility claimed once a day. It has no cash value and is never sold. Spent credit is final.</li>
              <li className="flex gap-2"><span className="text-neutral-600">—</span> Directing credit toward a submission creates a public record on the board. Your email, balance and credit history remain private to your account.</li>
              <li className="flex gap-2"><span className="text-neutral-600">—</span> Identity appears alongside a record only when you elect it per action; otherwise records stand unattributed.</li>
              <li className="flex gap-2"><span className="text-neutral-600">—</span> This experiment is not a trading or investment product. Charts are decorative, and nothing here constitutes advice.</li>
            </ul>
          </section>

          {/* confirmations */}
          <section className="space-y-2" aria-label="Confirmations">
            {([
              ["docs", "I have read and accept the Terms of Service, Privacy Policy and Disclaimer."],
              ["age", "I confirm I am 18 years or older and legally eligible to use this platform, and that I take part voluntarily and at my own risk."],
            ] as const).map(([key, label]) => {
              const val = key === "docs" ? acceptedDocs : confirmedEligibility;
              const set = key === "docs" ? setAcceptedDocs : setConfirmedEligibility;
              return (
                <button
                  key={key}
                  onClick={() => set((c) => !c)}
                  aria-pressed={val}
                  className="flex w-full items-start gap-3 rounded-lg border border-neutral-800 px-4 py-3 text-left text-xs leading-relaxed text-neutral-300 transition-colors hover:border-neutral-600"
                >
                  <span
                    className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border ${
                      val ? "border-primary bg-primary text-black" : "border-neutral-600"
                    }`}
                    aria-hidden
                  >
                    {val ? <Check aria-hidden className="size-3" strokeWidth={3} /> : null}
                  </span>
                  {label}
                </button>
              );
            })}
          </section>

          <Button
            onClick={accept}
            disabled={!canAccept}
            className="h-11 w-full rounded-lg text-sm font-semibold tracking-wide"
          >
            Agree and continue
          </Button>

          {!confirmOut ? (
            <button
              onClick={() => setConfirmOut(true)}
              className="w-full text-center text-xs font-medium text-neutral-500 transition-colors hover:text-neutral-300"
            >
              Decline — browse in read-only mode
            </button>
          ) : (
            <button
              onClick={decline}
              className="w-full rounded-lg border border-hot/50 bg-hot/10 px-4 py-2.5 text-center text-xs font-semibold leading-relaxed text-hot transition-colors hover:bg-hot/20"
            >
              Read-only mode limits this device: browsing remains available, while pump, choke,
              submit and sign-in functions are disabled. Click to confirm declining.
            </button>
          )}

          <p className="text-center text-[10px] leading-relaxed text-neutral-600">
            Your decision is recorded with a timestamp for compliance purposes.
            Version {TERMS_VERSION}.
          </p>
        </div>
      </div>
    </div>

  );
}
