"use client";

import { Eye, Sun, Moon, Plus, LayoutGrid, Radio, BarChart3, Menu, Search } from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { DrawerNav } from "@/components/Nav";
import { cn } from "@/lib/utils";

interface TopBarProps {
  viewers: number;
  connected: boolean;
  view: "feed" | "ranks";
  onViewChange: (v: "feed" | "ranks") => void;
  onSubmit: () => void;
  demo: boolean;
  stats?: { totalViews: number; ppc: number }; // system-wide board stats
}

export function TopBar({ viewers, connected, view, onViewChange, onSubmit, demo, stats }: TopBarProps) {
  const { theme, setTheme } = useTheme();

  return (
    <header className="fixed inset-x-0 top-0 z-50 pt-safe">
      <div className="pointer-events-none absolute inset-0 h-24 bg-gradient-to-b from-background via-background/80 to-transparent" />
      <div className="relative flex items-center justify-between gap-2 px-3 pt-2 sm:px-5">
        <button
          onClick={() => onViewChange("feed")}
          className="flex items-center gap-1.5 text-left"
          aria-label="OUTCHOKE.LOL home"
        >
          <span className="text-2xl" aria-hidden>
            🫳
          </span>
          <span className="hidden text-lg font-black tracking-tighter sm:inline">
            OUTCHOKE<span className="text-primary">.LOL</span>
          </span>
          {demo && (
            <Badge variant="outline" className="border-hot/60 text-[10px] text-hot font-black">
              DEMO
            </Badge>
          )}
        </button>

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
          {stats && (
            <>
              <div
                className="glass hidden items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-black tabular-nums sm:flex"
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
                className="glass flex items-center gap-1 rounded-full border border-primary/40 px-2.5 py-1 text-xs font-black tabular-nums"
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
            </>
          )}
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

          <Button
            variant="outline"
            size="icon"
            className="size-9 rounded-full"
            onClick={() => window.dispatchEvent(new Event("outchoke-open-search"))}
            aria-label="search the board"
          >
            <Search className="size-4" />
          </Button>

          <Button
            variant="outline"
            size="icon"
            className="size-9 rounded-full"
            onClick={() => onViewChange(view === "feed" ? "ranks" : "feed")}
            aria-label={view === "feed" ? "show leaderboard" : "show feed"}
          >
            {view === "feed" ? <LayoutGrid className="size-4" /> : <Radio className="size-4" />}
          </Button>

          <Button variant="outline" size="icon" className="size-9 rounded-full" asChild>
            <Link href="/stats" aria-label="system stats">
              <BarChart3 className="size-4" />
            </Link>
          </Button>

          <Button
            variant="outline"
            size="icon"
            className="size-9 rounded-full"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            aria-label="toggle theme"
          >
            <Sun className="size-4 rotate-0 scale-100 transition-transform dark:-rotate-90 dark:scale-0" />
            <Moon className="absolute size-4 rotate-90 scale-0 transition-transform dark:rotate-0 dark:scale-100" />
          </Button>

          {/* mobile drawer */}
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="size-9 rounded-full lg:hidden" aria-label="menu">
                <Menu className="size-4" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 p-4">
              <SheetHeader className="sr-only">
                <SheetTitle>navigation</SheetTitle>
              </SheetHeader>
              <DrawerNav />
            </SheetContent>
          </Sheet>

          <Button
            size="sm"
            className="rounded-full font-black"
            onClick={onSubmit}
            aria-label="submit a site"
          >
            <Plus className="size-4" />
            <span className="hidden sm:inline">SITE</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
