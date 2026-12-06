"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import {
  BarChart3, CalendarDays, CircleHelp, Eye, Flame, FolderKanban, Handshake, Mail, Moon, Plus, Search, Sun, TrendingUp, Trophy,
} from "lucide-react";
import { useTermsDeclined } from "@/components/TermsGate";
import { BrandLogo } from "@/components/BrandLogo";
import { loginHref } from "@/components/SignInButton";
import { AccountMenu } from "@/components/AccountMenu";
import { DailyClaimButton } from "@/components/DailyClaim";
import { useSession } from "@/components/SessionProvider";
import { cn } from "@/lib/utils";

interface StageSidebarProps {
  stats?: { totalViews: number; totalPower: number; listed?: number };
  mobile?: boolean;
  onAction?: () => void;
}

/** THE nav — one sidebar for the whole app: desktop left rail + mobile
 *  more-sheet. Nothing duplicated anywhere else. */
export function StageSidebar({ stats, mobile = false, onAction }: StageSidebarProps) {
  const pathname = usePathname();
  const declined = useTermsDeclined();
  // Identity is seeded server-side and re-seeds on every navigation (the
  // root layout re-verifies the cookie per request) — no post-mount fetch.
  const { user } = useSession();
  const { theme, setTheme } = useTheme() as { theme?: string; setTheme: (t: string) => void };

  const links = [
    { href: "/", label: "for you", Icon: Flame },
    { href: "/ranks", label: "the ranks", Icon: Trophy },
    { href: "/u", label: "pumpers", Icon: Handshake },
    { href: "/stats", label: "stats", Icon: BarChart3 },
    { href: "/day", label: "recap", Icon: CalendarDays },
    { href: "/how-it-works", label: "how it works", Icon: CircleHelp },
  ];
  const legal = [
    { href: "/terms", label: "terms" },
    { href: "/privacy", label: "privacy" },
    { href: "/disclaimer", label: "disclaimer" },
    { href: "/branding", label: "branding" },
  ];

  return (
    <nav
      aria-label="primary"
      className={cn(
        "flex flex-col justify-between overflow-y-auto border-border/60 bg-background/70 px-3 py-4 pb-8 backdrop-blur-md",
        mobile ? "h-full w-full" : "fixed inset-y-0 left-0 z-[120] hidden w-60 border-r lg:flex"
      )}
    >
      <div>
        <BrandLogo className="mb-3 px-1" onClick={onAction} />

        <button
          onClick={() => {
            window.dispatchEvent(new Event("outchoke-open-search"));
            onAction?.();
          }}
          className="mb-3 flex w-full items-center gap-2 rounded-full bg-muted/60 px-3 py-2 text-left text-xs font-bold text-muted-foreground transition-colors hover:bg-muted"
        >
          <Search className="size-3.5" aria-hidden />
          search
        </button>

        <div className="flex flex-col gap-1">
          {links.map(({ href, label, Icon }) => {
            const active = href === "/" ? pathname === "/" || pathname.startsWith("/p/") : pathname.startsWith(href);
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
                <Icon className="size-4 shrink-0" aria-hidden />
                {label}
              </Link>
            );
          })}
        </div>

        {/* live system stats */}
        {stats && (
          <div className="mt-4 flex flex-col gap-1.5">
            {(stats.listed ?? 0) > 0 && (
              <Link
                href="/ranks"
                onClick={onAction}
                className="flex items-center justify-between rounded-xl bg-muted/40 px-3 py-2 text-xs font-black tabular-nums transition-colors hover:bg-muted/60"
              >
                <span className="flex items-center gap-2">
                  <FolderKanban className="size-3.5 text-foreground" aria-hidden />
                  {stats.listed!.toLocaleString("en-US")}
                </span>
                <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">listed</span>
              </Link>
            )}
            <Link
              href="/stats"
              className="flex items-center justify-between rounded-xl bg-muted/40 px-3 py-2 text-xs font-black tabular-nums transition-colors hover:bg-muted/60"
            >
              <span className="flex items-center gap-2">
                <Eye className="size-3.5 text-muted-foreground" aria-hidden />
                {stats.totalViews.toLocaleString("en-US")}
              </span>
              <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">visits</span>
            </Link>
            <Link
              href="/stats"
              className="flex items-center justify-between rounded-xl bg-muted/40 px-3 py-2 text-xs font-black tabular-nums transition-colors hover:bg-muted/60"
            >
              <span className="flex items-center gap-2">
                <TrendingUp className="size-3.5 text-primary" aria-hidden />
                {stats.totalPower.toLocaleString("en-US", { maximumFractionDigits: 0 })}
              </span>
              <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">power</span>
            </Link>
          </div>
        )}
      </div>

      <div className="mt-6">
        {user ? (
          <>
            <AccountMenu onAction={onAction} />
          </>
        ) : !declined ? (
          <button
            onClick={() => {
              window.location.href = loginHref();
              onAction?.();
            }}
            className="mb-2 mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-muted/40 px-3 py-2.5 text-xs font-black uppercase tracking-wider transition-colors hover:bg-muted/60"
          >
            <Mail className="size-3.5" aria-hidden />
            sign in
          </button>
        ) : (
          <div className="mb-2 rounded-xl bg-muted/40 px-3 py-2.5 text-center text-[10px] font-black uppercase tracking-widest text-muted-foreground">
            read-only mode
          </div>
        )}

        <div className="flex flex-col gap-1">
          {legal.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              onClick={onAction}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2 text-[11px] font-bold transition-colors",
                pathname.startsWith(href)
                  ? "text-foreground"
                  : "text-muted-foreground hover:bg-background/60 hover:text-foreground"
              )}
            >
              {label}
            </Link>
          ))}
        </div>

        {!declined && (
          <button
            onClick={() => {
              window.dispatchEvent(new Event("outchoke-open-submit"));
              onAction?.();
            }}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-primary px-3 py-2.5 text-xs font-black uppercase tracking-wider text-black transition-transform hover:scale-[1.02]"
          >
            <Plus className="size-4" aria-hidden />
            submit your site
          </button>
        )}

        {!declined && <DailyClaimButton />}

        <button
          onClick={() => {
            setTheme(theme === "dark" ? "light" : "dark");
            onAction?.();
          }}
          className="mt-2 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-black uppercase tracking-wider text-muted-foreground transition-colors hover:bg-background/60 hover:text-foreground"
        >
          {theme === "dark" ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
          {theme === "dark" ? "dark" : "light"}
        </button>

        <div className="mt-3 border-t border-border/40 px-1 pt-3 text-left text-[9px] font-bold leading-relaxed text-muted-foreground">
          © all rights reserved
          <br />
          built by{" "}
          <a
            href="https://x.com/_solo_engineer"
            target="_blank"
            rel="noopener noreferrer"
            className="text-foreground underline decoration-primary/60 hover:text-primary"
          >
            @_solo_engineer
          </a>
        </div>
      </div>
    </nav>
  );
}
