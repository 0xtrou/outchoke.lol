"use client";

export function XLogo({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`${className} fill-current`} aria-hidden>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

export function TwitterButton({
  label = "sign in with x",
  /** Optional pre-login intent (e.g. "submit") — stashed so the post-login
   *  page can reopen the flow the user was in. Never trusted server-side. */
  intent,
}: {
  label?: string;
  intent?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        if (intent) {
          try {
            sessionStorage.setItem("outchoke-login-intent", intent);
          } catch {
            /* storage blocked — login still works, flow reopen is best-effort */
          }
        }
        window.location.href = "/api/auth/login";
      }}
      className="mt-2 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-border/60 bg-foreground text-sm font-black uppercase tracking-wide text-background transition-all hover:opacity-90 active:scale-[0.98]"
    >
      <XLogo />
      {label}
    </button>
  );
}
