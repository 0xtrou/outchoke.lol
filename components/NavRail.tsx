"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Hand } from "lucide-react";
import { NAV_LINKS } from "@/components/Nav";
import { cn } from "@/lib/utils";

/** TikTok-style left sidebar — icon + label, desktop only; mobile keeps the drawer. */
export function NavRail() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="primary"
      className="fixed inset-y-0 left-0 z-[120] hidden w-44 flex-col justify-between border-r border-border/60 bg-background/70 px-3 py-4 backdrop-blur-md lg:flex"
    >
      <div>
        <Link
          href="/"
          aria-label="OUTCHOKE.LOL home"
          className="mb-4 flex items-center gap-2 px-1"
        >
          <Hand className="size-6 text-primary" />
          <span className="text-sm font-black leading-none tracking-tighter">
            OUTCHOKE<span className="text-primary">.LOL</span>
          </span>
        </Link>

        <div className="flex flex-col gap-1">
          {NAV_LINKS.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-black uppercase tracking-wider transition-colors",
                  active
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:bg-background/60 hover:text-foreground"
                )}
              >
                <Icon className="size-5 shrink-0" aria-hidden />
                {label}
              </Link>
            );
          })}
        </div>
      </div>

      <div className="px-1 text-[9px] font-black uppercase tracking-widest text-muted-foreground">
        every product,
        <br />
        one leaderboard
      </div>
    </nav>
  );
}
