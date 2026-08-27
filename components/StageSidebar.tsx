"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import {
  BarChart3, CalendarDays, CircleHelp, Eye, Flame, FolderKanban, Gift, Handshake, Moon, Plus, Search, Sun, TrendingUp, Trophy, Zap,
} from "lucide-react";
import { useTermsDeclined } from "@/components/TermsGate";
import { BrandLogo } from "@/components/BrandLogo";
import { XLogo } from "@/components/TwitterButton";
import { AccountMenu } from "@/components/AccountMenu";
import { useSession } from "@/components/SessionProvider";
import { SIGNUP_CLAIM_POWER } from "@/lib/power";
import { cn } from "@/lib/utils";

interface StageSidebarProps {
  stats?: { totalViews: number; ppc: number; listed?: number };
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

  // Claim offer visibility rides the SERVER-derived profile flag
  // (layout/auth-me enrichment). No client cache — the ledger is truth;
  // unknown flag = show the offer, the claim POST is fail-closed anyway.
  const [welcomeHidden, setWelcomeHidden] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const welcomeClaimed = user?.signupGrantClaimed === true || welcomeHidden;

  const claimWelcomePower = async () => {
    if (!user) {
      window.location.href = "/api/auth/login";
      onAction?.();
      return;
    }
    if (claiming) return;
    setClaiming(true);
    try {
      const res = await fetch("/api/power/claim", { method: "POST" });
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; alreadyClaimed?: boolean; granted?: number; error?: string }
        | null;
      if (res.status === 401) {
        window.location.href = "/api/auth/login";
        onAction?.();
        return;
      }
      if (data?.ok || data?.alreadyClaimed) {
        setWelcomeHidden(true);
        toast.success(data.ok ? `+${data.granted ?? SIGNUP_CLAIM_POWER} POWER poured into your wallet` : "welcome pack already claimed");
      } else {
        toast.error(data?.error ?? "claim failed. try again.");
      }
    } catch {
      toast.error("network choked. try again");
    } finally {
      setClaiming(false);
    }
  };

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
  ];

  return (
    <nav
      aria-label="primary"
      className={cn(
        "flex flex-col justify-between overflow-y-auto border-border/60 bg-background/70 px-3 py-4 backdrop-blur-md",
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
                {stats.ppc.toFixed(2)}
              </span>
              <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">power</span>
            </Link>
          </div>
        )}
      </div>

      <div>
        {user ? (
          <>
            <AccountMenu onAction={onAction} />
            {/* session-private listings — sits directly under the console */}
            <Link
              href="/projects"
              onClick={onAction}
              className={cn(
                "mb-2 flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-black uppercase tracking-wider transition-colors",
                pathname.startsWith("/projects")
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:bg-background/60 hover:text-foreground"
              )}
            >
              <FolderKanban className="size-3.5 shrink-0" aria-hidden />
              my projects
            </Link>
          </>
        ) : !declined ? (
          <button
            onClick={() => {
              window.location.href = "/api/auth/login";
              onAction?.();
            }}
            className="mb-2 mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-muted/40 px-3 py-2.5 text-xs font-black uppercase tracking-wider transition-colors hover:bg-muted/60"
          >
            <XLogo className="size-3.5" />
            sign in with x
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

        {!declined && !welcomeClaimed && (
          <button
            onClick={claimWelcomePower}
            disabled={claiming}
            aria-label={`claim ${SIGNUP_CLAIM_POWER} power free — once per account`}
            className="cursor-pointer group mt-3 flex w-full items-center gap-2.5 overflow-hidden rounded-xl border border-dashed border-primary/50 bg-primary/[0.07] px-3 py-3 text-left transition-colors hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-wait disabled:opacity-60"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15">
              <Gift
                className="size-4 text-primary transition-transform duration-300 group-hover:-rotate-12 group-hover:scale-110"
                aria-hidden
              />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[11px] font-black uppercase text-primary">
                {claiming ? "pouring your pack…" : `claim ${SIGNUP_CLAIM_POWER} power`}
              </span>
              <span className="block truncate text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
                free
              </span>
            </span>
            <Zap className="size-3.5 shrink-0 animate-pulse text-primary/70" aria-hidden />
          </button>
        )}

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
            href="https://x.com/_trou3"
            target="_blank"
            rel="noopener noreferrer"
            className="text-foreground underline decoration-primary/60 hover:text-primary"
          >
            @_trou3
          </a>
        </div>
      </div>
    </nav>
  );
}
