"use client";

import { Eye, Sun, Moon, Plus, LayoutGrid, Radio, BarChart3, Menu, FileText, Shield, AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface TopBarProps {
  viewers: number;
  connected: boolean;
  view: "feed" | "ranks";
  onViewChange: (v: "feed" | "ranks") => void;
  onSubmit: () => void;
  demo: boolean;
}

export function TopBar({ viewers, connected, view, onViewChange, onSubmit, demo }: TopBarProps) {
  const { theme, setTheme } = useTheme();

  return (
    <header className="fixed inset-x-0 top-0 z-50 pt-safe lg:hidden">
      <div className="pointer-events-none absolute inset-0 h-24 bg-gradient-to-b from-background via-background/80 to-transparent" />
      <div className="relative flex items-center justify-between gap-2 px-3 pt-2 sm:px-5">
        <button
          onClick={() => onViewChange("feed")}
          className="flex items-center gap-1.5 text-left"
          aria-label="OUTDOOR.LOL home"
        >
          <span className="text-2xl" aria-hidden>
            ⛰️
          </span>
          <span className="hidden text-lg font-black tracking-tighter sm:inline">
            OUTDOOR<span className="text-primary">.LOL</span>
          </span>
          {demo && (
            <Badge variant="outline" className="border-hot/60 text-[10px] text-hot font-black">
              DEMO
            </Badge>
          )}
        </button>

        <div className="flex items-center gap-1.5">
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
            onClick={() => onViewChange(view === "feed" ? "ranks" : "feed")}
            aria-label={view === "feed" ? "show leaderboard" : "show feed"}
          >
            {view === "feed" ? <LayoutGrid className="size-4" /> : <Radio className="size-4" />}
          </Button>

          <Button
            variant="outline"
            size="icon"
            className="size-9 rounded-full"
            asChild
          >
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

          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="size-9 rounded-full" aria-label="menu">
                <Menu className="size-4" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-64">
              <SheetHeader className="text-left">
                <SheetTitle className="text-sm font-black uppercase tracking-tight">
                  ⛰️ outdoor<span className="text-primary">.lol</span>
                </SheetTitle>
              </SheetHeader>
              <nav className="mt-2 space-y-1 px-2" aria-label="legal">
                {[
                  { href: "/terms", label: "terms", icon: FileText },
                  { href: "/privacy", label: "privacy", icon: Shield },
                  { href: "/disclaimer", label: "disclaimer", icon: AlertTriangle },
                ].map(({ href, label, icon: Icon }) => (
                  <a
                    key={href}
                    href={href}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-black uppercase tracking-wide text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                  >
                    <Icon className="size-4" />
                    {label}
                  </a>
                ))}
              </nav>
            </SheetContent>
          </Sheet>

          <Button
            size="sm"
            className="rounded-full font-black"
            onClick={onSubmit}
            aria-label="submit a .lol"
          >
            <Plus className="size-4" />
            <span className="hidden sm:inline">.LOL</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
