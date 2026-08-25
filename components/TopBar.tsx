"use client";

import { useEffect, useState } from "react";
import { Eye, Sun, Moon, Plus, LayoutGrid, Radio, BarChart3, Menu, Search, Handshake, Hand } from "lucide-react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { DrawerNav } from "@/components/Nav";
import { SearchBox } from "@/components/SearchBox";
import { termsDeclined } from "@/components/TermsGate";
import { cn } from "@/lib/utils";

// Rarely-opened modal — keep its module (form, inputs, dialog) out of the
// initial chunk. Loads on first open.
const SubmitModal = dynamic(
  () => import("@/components/SubmitModal").then((m) => m.SubmitModal),
  { ssr: false }
);

interface TopBarProps {
  /** live viewer count — omit on standalone pages that have no SSE connection */
  viewers?: number;
  connected?: boolean;
  view?: "feed" | "ranks";
  /** defaults to real-URL navigation (/ ↔ /ranks) */
  onViewChange?: (v: "feed" | "ranks") => void;
  stats?: { totalViews: number; ppc: number }; // system-wide board stats
  /** fired after a successful submit — lets App refresh its snapshot */
  onSubmitted?: () => void;
  /** set when the fixed ticker strip (h-7) shares the top — shifts bar content below it */
  belowTicker?: boolean;
}

/**
 * THE navbar — one component on every screen (feed /p/, ranks, details,
 * stats, pumper pages, legal). Mobile: no bar furniture — just logo, live
 * viewer pill (when wired) and the hamburger; every action lives in the left
 * drawer. Desktop (lg+) keeps the full inline bar. Self-contained: owns the
 * search palette and the submit modal so standalone server pages can drop it
 * in with zero wiring. Declined devices get zero money surfaces: no submit
 * button, no modal.
 */
export function TopBar({
  viewers,
  connected = false,
  view = "feed",
  onViewChange,
  stats,
  onSubmitted,
  belowTicker = false,
}: TopBarProps) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  // SSR-safe default: money surfaces stay hidden until the client proves consent.
  const [declined, setDeclined] = useState(true);

  useEffect(() => {
    setDeclined(termsDeclined());
    // DrawerNav + feed empty-state both dispatch this — one listener here owns the modal.
    const openSubmit = () => setSubmitOpen(true);
    window.addEventListener("outchoke-open-submit", openSubmit);
    return () => window.removeEventListener("outchoke-open-submit", openSubmit);
  }, []);

  const changeView =
    onViewChange ?? ((v: "feed" | "ranks") => router.push(v === "feed" ? "/" : "/ranks"));

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50 pt-safe">
        <div className="pointer-events-none absolute inset-0 h-24 bg-gradient-to-b from-background via-background/80 to-transparent" />
        <div className={`relative flex items-center justify-between gap-2 px-3 sm:px-5 ${belowTicker ? "pt-9" : "pt-2"}`}>
          <Link href="/" className="flex items-center gap-1.5 text-left" aria-label="OUTCHOKE.LOL home">
            <span className="text-2xl" aria-hidden>
              <Hand className="size-5 text-primary" aria-hidden />
            </span>
            <span className="hidden text-lg font-black tracking-tighter sm:inline">
              OUTCHOKE<span className="text-primary">.LOL</span>
            </span>
          </Link>

          {/* desktop inline links */}
          <nav className="hidden items-center gap-1 lg:flex" aria-label="primary">
            {[
              { href: "/about", label: "about" },
              { href: "/how-it-works", label: "how it works" },
              { href: "/terms", label: "terms" },
              { href: "/privacy", label: "privacy" },
              { href: "/disclaimer", label: "disclaimer" },
            ].map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="rounded-full px-3 py-1.5 text-[11px] font-black uppercase tracking-widest text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
              >
                {l.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-1.5">
            {/* system chips — desktop only, drawer has the rest on mobile */}
            {stats && (
              <>
                <div
                  className="glass hidden items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-black tabular-nums lg:flex"
                  title="all-time visitors across the wave"
                >
                  <Eye className="size-3.5 text-muted-foreground" aria-hidden />
                  {stats.totalViews.toLocaleString("en-US")}
                  <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">
                    visits
                  </span>
                </div>
                <Link
                  href="/ranks"
                  className="glass hidden items-center gap-1 rounded-full border border-primary/40 px-2.5 py-1 text-xs font-black tabular-nums lg:flex"
                  title="OUTCHOKE INDEX — system $ per choke"
                >
                  <span className="text-[10px]" aria-hidden>
                    📈
                  </span>
                  <span className="text-primary">${stats.ppc.toFixed(2)}</span>
                  <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">
                    /choke
                  </span>
                </Link>
                <Link
                  href="/u"
                  className="glass hidden items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-black lg:flex"
                  title="pumper ranks — the hands behind the wave"
                >
                  <Handshake className="size-3.5" aria-hidden />
                  <span className="text-muted-foreground">pumpers</span>
                </Link>
              </>
            )}

            {/* live viewers — the one stat mobile keeps in the bar (only when wired) */}
            {viewers !== undefined && (
              <div className="glass flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold tabular-nums">
                <Eye className="size-3.5 text-muted-foreground" aria-hidden />
                {viewers.toLocaleString()}
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    connected ? "bg-primary animate-pulse" : "bg-muted-foreground"
                  )}
                  title={connected ? "live" : "reconnecting"}
                />
              </div>
            )}

            <Button
              variant="outline"
              size="icon"
              className="hidden size-9 rounded-full lg:inline-flex"
              onClick={() => window.dispatchEvent(new Event("outchoke-open-search"))}
              aria-label="search the board"
            >
              <Search className="size-4" />
            </Button>

            <Button
              variant="outline"
              size="icon"
              className="hidden size-9 rounded-full lg:inline-flex"
              onClick={() => changeView(view === "feed" ? "ranks" : "feed")}
              aria-label={view === "feed" ? "show leaderboard" : "show feed"}
            >
              {view === "feed" ? <BarChart3 className="size-4" /> : <Radio className="size-4" />}
            </Button>

            <Button variant="outline" size="icon" className="hidden size-9 rounded-full lg:inline-flex" asChild>
              <Link href="/stats" aria-label="system stats">
                <LayoutGrid className="size-4" />
              </Link>
            </Button>

            <Button
              variant="outline"
              size="icon"
              className="hidden size-9 rounded-full lg:inline-flex"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              aria-label="toggle theme"
            >
              <Sun className="size-4 rotate-0 scale-100 transition-transform dark:-rotate-90 dark:scale-0" />
              <Moon className="absolute size-4 rotate-90 scale-0 transition-transform dark:rotate-0 dark:scale-100" />
            </Button>

            {!declined && (
              <Button
                size="sm"
                className="hidden rounded-full font-black lg:inline-flex"
                onClick={() => setSubmitOpen(true)}
                aria-label="submit a site"
              >
                <Plus className="size-4" />
                SITE
              </Button>
            )}

            {/* mobile drawer — the whole navbar lives here */}
            <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
              <SheetTrigger asChild>
                <Button variant="outline" size="icon" className="size-9 rounded-full lg:hidden" aria-label="menu">
                  <Menu className="size-4" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-4">
                <SheetHeader className="sr-only">
                  <SheetTitle>navigation</SheetTitle>
                </SheetHeader>
                <DrawerNav onAction={() => setDrawerOpen(false)} />
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      <SearchBox />
      {!declined && (
        <SubmitModal
          open={submitOpen}
          onOpenChange={setSubmitOpen}
          onSubmitted={onSubmitted ?? (() => {})}
        />
      )}
    </>
  );
}
