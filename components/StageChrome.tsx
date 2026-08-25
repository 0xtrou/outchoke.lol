"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { BarChart3, Flame, Menu } from "lucide-react";
import { StageSidebar } from "@/components/StageSidebar";
import { SearchBox } from "@/components/SearchBox";

// Rarely-opened modal — keep its module (form, inputs, dialog) out of the
// initial chunk. Loads on first open.
const SubmitModal = dynamic(
  () => import("@/components/SubmitModal").then((m) => m.SubmitModal),
  { ssr: false }
);

interface StageChromeProps {
  stats?: { totalViews: number; ppc: number };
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [liveStats, setLiveStats] = useState(stats);

  useEffect(() => {
    const open = () => setSubmitOpen(true);
    window.addEventListener("outchoke-open-submit", open);
    return () => window.removeEventListener("outchoke-open-submit", open);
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
        setLiveStats({ totalViews: views, ppc: cents / Math.max(chokes, 1) / 100 });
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

  return (
    <>
      <StageSidebar stats={liveStats} />

      {/* TikTok bottom tab bar (mobile) — navigation lives HERE,
          never in a top strip; the running text owns the top. */}
      <nav className="fixed inset-x-0 bottom-0 z-[120] flex items-stretch justify-around border-t border-white/10 bg-background/85 pb-[env(safe-area-inset-bottom)] text-[10px] font-black uppercase tracking-widest backdrop-blur-md lg:hidden">
        <Link href="/" className="flex flex-col items-center gap-0.5 px-4 py-2 text-muted-foreground hover:text-foreground">
          <Flame className="size-4" aria-hidden /> wave
        </Link>
        <Link href="/ranks" className="flex flex-col items-center gap-0.5 px-4 py-2 text-muted-foreground hover:text-foreground">
          <BarChart3 className="size-4" aria-hidden /> ranks
        </Link>
        <button
          onClick={() => setMenuOpen(true)}
          className="flex flex-col items-center gap-0.5 px-4 py-2 text-muted-foreground hover:text-foreground"
          aria-label="open menu"
        >
          <Menu className="size-4" aria-hidden /> more
        </button>
      </nav>

      {menuOpen && (
        <div className="fixed inset-0 z-[200] bg-background/80 backdrop-blur-sm lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-y-0 left-0 w-64 border-r border-border/60 bg-background p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-widest text-muted-foreground">menu</span>
              <button onClick={() => setMenuOpen(false)} className="text-xs font-bold text-muted-foreground">close ✕</button>
            </div>
            <StageSidebar
              stats={liveStats}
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
        onSubmitted={onSubmitted ?? (() => {})}
      />
    </>
  );
}
