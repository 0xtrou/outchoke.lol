"use client";

import { Mail } from "lucide-react";
import { cn } from "@/lib/utils";

export const LOGIN_INTENT_KEY = "outchoke-login-intent";

/** Where /login sends you back to — same-origin paths only. */
export function loginHref(next?: string): string {
  const n = next ?? (typeof window !== "undefined" ? window.location.pathname + window.location.search : "/");
  return n && n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/login") ? `/login?next=${encodeURIComponent(n)}` : "/login";
}

/**
 * The one sign-in entry point: email + 6-digit code on /login, then back to
 * where you were. Optional `intent` (e.g. "submit") is stashed so the page you
 * return to can reopen the flow you were in. Never trusted server-side.
 */
export function SignInButton({
  label = "sign in with email",
  intent,
  className,
}: {
  label?: string;
  intent?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        if (intent) {
          try {
            sessionStorage.setItem(LOGIN_INTENT_KEY, intent);
          } catch {
            /* storage blocked — sign-in still works, flow reopen is best-effort */
          }
        }
        window.location.href = loginHref();
      }}
      className={cn(
        "mt-2 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-border/60 bg-foreground text-sm font-black uppercase tracking-wide text-background transition-all hover:opacity-90 active:scale-[0.98]",
        className
      )}
    >
      <Mail className="size-4" aria-hidden />
      {label}
    </button>
  );
}
