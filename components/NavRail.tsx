"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Hand } from "lucide-react";
import { NAV_LINKS } from "@/components/Nav";
import { cn } from "@/lib/utils";

/** TikTok-style slim left rail — desktop only; mobile keeps the drawer. */
export function NavRail() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="primary"
      className="fixed inset-y-0 left-0 z-[120] hidden w-16 flex-col items-center justify-between border-r border-border/60 bg-background/70 py-4 backdrop-blur-md lg:flex"
    >
      <Link href="/" aria-label="OUTCHOKE.LOL home" className="mb-2">
        <Hand className="size-6 text-primary transition-transform hover:scale-110" />
      </Link>
      <div className="flex flex-col items-center gap-1">
        {NAV_LINKS.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              title={label}
              className={cn(
                "flex size-11 items-center justify-center rounded-xl transition-colors",
                active
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:bg-background/60 hover:text-foreground"
              )}
            >
              <Icon className="size-5" aria-hidden />
            </Link>
          );
        })}
      </div>
      <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground [writing-mode:vertical-lr]">
        outchoke.lol
      </span>
    </nav>
  );
}
