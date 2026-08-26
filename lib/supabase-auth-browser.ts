import { createBrowserClient } from "@supabase/ssr";

export const SUPABASE_AUTH_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_AUTH_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

/** Browser-side auth client — PKCE verifier lives in cookies so the server
 *  callback can complete the exchange. */
export function supabaseAuthBrowser() {
  return createBrowserClient(SUPABASE_AUTH_URL, SUPABASE_AUTH_ANON_KEY, {
    auth: { flowType: "pkce", detectSessionInUrl: false },
  });
}
