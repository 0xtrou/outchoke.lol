"use client";

import {
  SUPABASE_AUTH_ANON_KEY,
  SUPABASE_AUTH_URL,
  supabaseAuthBrowser,
} from "@/lib/supabase-auth-browser";

function XLogo() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 fill-current" aria-hidden>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

export function TwitterButton({ label = "sign in with x" }: { label?: string }) {
  async function signIn() {
    if (!SUPABASE_AUTH_URL || !SUPABASE_AUTH_ANON_KEY) return;
    // Official Supabase OAuth init: SDK builds the PKCE challenge and parks
    // the verifier in cookies; provider=x is the OAuth2 X flow (legacy
    // provider=twitter is OAuth1 and fails silently).
    const sb = supabaseAuthBrowser();
    const { data, error } = await sb.auth.signInWithOAuth({
      provider: "x",
      options: {
        redirectTo: `${window.location.origin}/api/auth/callback`,
        skipBrowserRedirect: true,
      },
    });
    if (!error && data?.url) window.location.href = data.url;
  }

  return (
    <button
      type="button"
      onClick={signIn}
      className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-border/60 bg-foreground text-sm font-black uppercase tracking-wide text-background transition-all hover:opacity-90 active:scale-[0.98]"
    >
      <XLogo />
      {label}
    </button>
  );
}
