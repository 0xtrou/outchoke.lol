"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, FolderKanban, LogOut, Zap } from "lucide-react";
import { XLogo } from "@/components/TwitterButton";
import { useSession } from "@/components/SessionProvider";
import { xAvatarSrc } from "@/lib/validate";
import { fmtInt } from "@/lib/power";
import { cn } from "@/lib/utils";
import { usePathname } from "next/navigation";

/**
 * The authed account chip + its dropdown — lives once in THE nav
 * (StageSidebar) and inherits both the desktop rail and the mobile sheet.
 * Shows the LIVE power balance next to the handle; the balance rides the
 * shared session wallet mirror (claim pours, pump spends and topups patch
 * it app-wide) and re-reads the ledger every time the menu opens.
 */
export function AccountMenu({ onAction }: { onAction?: () => void }) {
  const { user, wallet, refreshWallet } = useSession();
  const [open, setOpen] = useState(false);
  const balance = wallet?.power ?? null;
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  // ledger is truth — re-read on open so actions made elsewhere in the tab
  // that bypass the mirror still reflect within one click
  useEffect(() => {
    if (!open) return;
    void refreshWallet();
  }, [open, refreshWallet]);

  const close = useCallbackRef(() => {
    setOpen(false);
    onAction?.();
  });

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user) return null;

  return (
    <div className="relative mb-2" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex w-full items-center justify-between gap-2 rounded-xl bg-muted/40 px-2.5 py-2 transition-colors hover:bg-muted/60"
      >
        <span className="flex min-w-0 items-center gap-2 text-xs font-black tracking-wide">
          {user.avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={xAvatarSrc(user.avatar)} alt="" className="size-5 shrink-0 rounded-full" />
          ) : (
            <XLogo className="size-3.5 shrink-0" />
          )}
          <span className="truncate">@{user.handle}</span>
          <span
            className="ml-auto flex shrink-0 items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[11px] font-black tabular-nums text-primary"
            title="your power balance"
          >
            <Zap className="size-3" aria-hidden />
            {balance === null ? "…" : fmtInt(balance)}
          </span>
        </span>
        <ChevronDown
          className={`size-3.5 shrink-0 text-muted-foreground transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="account"
          className="absolute bottom-full left-0 z-[130] mb-1 w-full overflow-hidden rounded-xl border border-border/60 bg-background shadow-lg shadow-black/20"
        >
          <a
            role="menuitem"
            href={`https://x.com/${user.handle}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={close}
            className="flex items-center gap-2 border-b border-border/40 px-3 py-2.5 text-[11px] font-bold text-muted-foreground transition-colors hover:bg-background/60 hover:text-foreground"
          >
            {user.avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={xAvatarSrc(user.avatar)} alt="" className="size-4 shrink-0 rounded-full" />
            ) : (
              <XLogo className="size-3 shrink-0" />
            )}
            view your x profile
          </a>
          <Link
            role="menuitem"
            href="/console"
            onClick={close}
            className={cn(
              "flex items-center gap-2 px-3 py-2.5 text-xs font-black uppercase tracking-wider transition-colors",
              pathname.startsWith("/console")
                ? "bg-primary/15 text-primary"
                : "text-muted-foreground hover:bg-background/60 hover:text-foreground"
            )}
          >
            <Zap className="size-4 shrink-0" aria-hidden />
            Console
          </Link>
          {/* session-private listings — sits directly under the console */}
          <Link
            href="/projects"
            onClick={onAction}
            className={cn(
              "mb-2 flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-black uppercase tracking-wider transition-colors",
              pathname.startsWith("/projects")
                ? "bg-primary/15 text-primary"
                : "text-muted-foreground hover:bg-background/60 hover:text-foreground"
            )}
          >
            <FolderKanban className="size-3.5 shrink-0" aria-hidden />
            my projects
          </Link>
          <a
            role="menuitem"
            href="/api/auth/logout"
            onClick={close}
            className="flex items-center gap-2 border-t border-border/40 px-3 py-2.5 text-xs font-black uppercase tracking-wider text-muted-foreground transition-colors hover:bg-background/60 hover:text-foreground"
          >
            <LogOut className="size-3.5 shrink-0" aria-hidden />
            log out
          </a>
        </div>
      )}
    </div>
  );
}

function useCallbackRef(fn: () => void): () => void {
  const ref = useRef(fn);
  ref.current = fn;
  return () => ref.current();
}

