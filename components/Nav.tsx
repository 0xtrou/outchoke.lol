"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Flame, Trophy, BarChart3, CircleHelp, Workflow, FileText, Shield, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

export const NAV_LINKS = [
  { href: "/", label: "the wave", icon: Flame },
  { href: "/ranks", label: "the ranks", icon: Trophy },
  { href: "/stats", label: "stats", icon: BarChart3 },
  { href: "/about", label: "about", icon: CircleHelp },
  { href: "/how-it-works", label: "how it works", icon: Workflow },
];

export const LEGAL_LINKS = [
  { href: "/terms", label: "terms", icon: FileText },
  { href: "/privacy", label: "privacy", icon: Shield },
  { href: "/disclaimer", label: "disclaimer", icon: AlertTriangle },
];

/** Drawer content: logo, primary nav, fine print. Used by the mobile
 *  hamburger (left Sheet). */
export function DrawerNav() {
  const pathname = usePathname();
  return (
    <div className="flex h-full flex-col">
      <Link href="/" className="flex items-center gap-2 px-1 py-2" aria-label="OUTCHOKE.LOL home">
        <span className="text-3xl" aria-hidden>
          🫳
        </span>
        <span className="text-lg font-black leading-none tracking-tighter">
          OUTCHOKE
          <span className="text-primary">.LOL</span>
        </span>
      </Link>

      <nav className="mt-4 space-y-1" aria-label="primary">
        {NAV_LINKS.map(({ href, label, icon: Icon }) => {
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
          {LEGAL_LINKS.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-wide transition-colors",
                pathname === href ? "text-primary" : "text-muted-foreground/80 hover:text-foreground"
              )}
            >
              <Icon className="size-3.5" />
              {label}
            </Link>
          ))}
        </nav>
      </div>

      <p className="mt-auto px-3 pb-2 text-[9px] font-black uppercase tracking-widest text-muted-foreground/50">
        money talks · .lol walks
      </p>
    </div>
  );
}
