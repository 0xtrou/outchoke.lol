"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { Flame, Trophy, BarChart3, FileText, Shield, AlertTriangle, Sun, Moon } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "the wave", icon: Flame },
  { href: "/ranks", label: "the ranks", icon: Trophy },
  { href: "/stats", label: "stats", icon: BarChart3 },
];

const LEGAL = [
  { href: "/terms", label: "terms", icon: FileText },
  { href: "/privacy", label: "privacy", icon: Shield },
  { href: "/disclaimer", label: "disclaimer", icon: AlertTriangle },
];

/** Desktop left sidebar: logo, primary nav, legal, theme. Hidden below lg
 *  (the top bar + its menu sheet cover mobile). */
export function Nav() {
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();

  return (
    <aside className="fixed inset-y-0 left-0 z-50 hidden w-56 flex-col border-r border-border/60 bg-card/40 p-4 backdrop-blur lg:flex">
      <Link href="/" className="flex items-center gap-2 px-2 py-1" aria-label="OUTDOOR.LOL home">
        <span className="text-3xl" aria-hidden>
          ⛰️
        </span>
        <span className="text-lg font-black leading-none tracking-tighter">
          OUTDOOR
          <span className="text-primary">.LOL</span>
        </span>
      </Link>

      <nav className="mt-8 space-y-1" aria-label="primary">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-black uppercase tracking-wide transition-colors",
                active
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              )}
              aria-current={active ? "page" : undefined}
            >
              <Icon className="size-4" />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-6 border-t border-border/60 pt-4">
        <p className="px-3 pb-2 text-[9px] font-black uppercase tracking-[0.25em] text-muted-foreground/60">
          the fine print
        </p>
        <nav className="space-y-0.5" aria-label="legal">
          {LEGAL.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-wide transition-colors",
                pathname === href
                  ? "text-primary"
                  : "text-muted-foreground/80 hover:text-foreground"
              )}
            >
              <Icon className="size-3.5" />
              {label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="mt-auto flex items-center justify-between px-2">
        <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground/50">
          money talks
        </span>
        <button
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          className="rounded-full border border-border/60 p-2 text-muted-foreground hover:text-foreground"
          aria-label="toggle theme"
        >
          <Sun className="size-4 rotate-0 scale-100 transition-transform dark:-rotate-90 dark:scale-0" />
          <Moon className="absolute size-4 rotate-90 scale-0 transition-transform dark:rotate-0 dark:scale-100" />
        </button>
      </div>
    </aside>
  );
}
