"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Menu } from "lucide-react";
import { toast } from "sonner";
import { StageSidebar } from "@/components/StageSidebar";
import { BrandLogo } from "@/components/BrandLogo";
import { SearchBox } from "@/components/SearchBox";
import { termsAccepted, termsDeclined } from "@/components/TermsGate";
import { toPower } from "@/lib/power";

// Rarely-opened modal — keep its module (form, inputs, dialog) out of the
// initial chunk. Loads on first open.
const SubmitModal = dynamic(
  () => import("@/components/SubmitModal").then((m) => m.SubmitModal),
  { ssr: false }
);

interface StageChromeProps {
  stats?: { totalViews: number; ppc: number; listed?: number };
  /** fired after a successful submit — lets live boards resync */
  onSubmitted?: () => void;
}

/**
 * THE app chrome — TikTok-style, on every screen: desktop left rail,
 * mobile bottom tabs + more-sheet. Owns the search palette and the submit
 * modal so any page drops it in with zero wiring. Standalone pages render
 * it bare; it self-supplies system stats from the same CDN-cached snapshot
 * the feed uses.
 */
export function StageChrome({ stats, onSubmitted }: StageChromeProps) {
  // Undecided consent: no nav of any kind — gate is the only interactive
  // thing on screen. Decided users get full chrome either way.
  const [undecided, setUndecided] = useState(true);
  useEffect(() => {
    const sync = () => setUndecided(!termsAccepted() && !termsDeclined());
    sync();
    window.addEventListener("outchoke-terms-accepted", sync);
    window.addEventListener("outchoke-terms-declined", sync);
    return () => {
      window.removeEventListener("outchoke-terms-accepted", sync);
      window.removeEventListener("outchoke-terms-declined", sync);
    };
  }, []);
  const [menuOpen, setMenuOpen] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [liveStats, setLiveStats] = useState(stats);
  const touchX = useRef(0);

  useEffect(() => {
    const open = () => setSubmitOpen(true);
    window.addEventListener("outchoke-open-submit", open);
    return () => window.removeEventListener("outchoke-open-submit", open);
  }, []);

  // Post-login return leg: the X callback lands on /?login=failed on any
  // failure (previously a silent no-op) and a stash from TwitterButton
  // reopens the flow the user signed in from. Intent is cosmetic only —
  // the modal re-gates on the real session.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("login") === "failed") {
      toast.error("x sign-in failed — give it another go.");
      params.delete("login");
      const qs = params.toString();
      window.history.replaceState(null, "", window.location.pathname + (qs ? `?${qs}` : ""));
    }
    try {
      const intent = sessionStorage.getItem("outchoke-login-intent");
      if (!intent) return;
      sessionStorage.removeItem("outchoke-login-intent");
      if (intent === "submit") setSubmitOpen(true);
    } catch {
      /* storage blocked — nothing to restore */
    }
  }, []);

  useEffect(() => {
    if (stats !== undefined) return;
    let dead = false;
    const load = async () => {
      try {
        const res = await fetch("/api/projects", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          projects?: Array<{ views?: number; usdCents?: number; clicks?: number }>;
        };
        const ps = data.projects ?? [];
        if (dead || !ps.length) return;
        const views = ps.reduce((a, p) => a + (p.views ?? 0), 0);
        const cents = ps.reduce((a, p) => a + (p.usdCents ?? 0), 0);
        const chokes = ps.reduce((a, p) => a + (p.clicks ?? 0), 0);
        setLiveStats({ totalViews: views, ppc: toPower(cents) / Math.max(chokes, 1), listed: ps.length });
      } catch {
        /* fail-open — chips just stay hidden */
      }
    };
    load();
    const t = setInterval(load, 30_000);
    return () => {
      dead = true;
      clearInterval(t);
    };
  }, [stats]);

  if (undecided) return null;

  return (
    <>
      <StageSidebar stats={stats ?? liveStats} />

      {/* ticker row (mobile): menu toggle + wordmark on the running text's left edge */}
      <div data-chromehide="print" className="fixed left-0 top-0 z-[130] flex h-7 items-center gap-1.5 bg-background/85 pr-2 backdrop-blur-sm lg:hidden">
        <button
          onClick={() => setMenuOpen(true)}
          aria-label="open menu"
          className="flex size-7 items-center justify-center text-foreground/90" style={{ marginLeft: 2 }}
        >
          <Menu className="size-4" aria-hidden />
        </button>
        <BrandLogo />
      </div>

      {menuOpen && (
        <div
          className="fixed inset-0 z-[200] bg-background/80 backdrop-blur-sm lg:hidden"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMenuOpen(false);
          }}
        >
          <div
            className="absolute inset-y-0 left-0 w-72 border-r border-border/60 bg-background p-4"
            onTouchStart={(e) => {
              touchX.current = e.touches[0].clientX;
            }}
            onTouchEnd={(e) => {
              if (touchX.current - e.changedTouches[0].clientX > 60) setMenuOpen(false);
            }}
          >
            <StageSidebar
              stats={stats ?? liveStats}
              mobile
              onAction={() => setMenuOpen(false)}
            />
          </div>
        </div>
      )}

      <SearchBox />
      <SubmitModal
        open={submitOpen}
        onOpenChange={setSubmitOpen}
        onSubmitted={onSubmitted ?? (() => { })}
      />
    </>
  );
}
