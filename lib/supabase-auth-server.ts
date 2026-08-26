import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

const SUPABASE_AUTH_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? "";
const SUPABASE_AUTH_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY ?? "";

/** Route-handler auth client bound to the request's cookies. */
export async function supabaseAuthServer() {
  const jar = await cookies();
  return createServerClient(SUPABASE_AUTH_URL, SUPABASE_AUTH_ANON_KEY, {
    auth: { flowType: "pkce" },
    cookies: {
      getAll() {
        return jar.getAll().map(({ name, value }) => ({ name, value }));
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            jar.set(name, value, options)
          );
        } catch {
          /* read-only cookie scope — supabase refreshes are dropped, fine here */
        }
      },
    },
  });
}
