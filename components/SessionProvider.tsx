"use client";

import { createContext, useCallback, useContext, useState } from "react";

export interface SessionUser {
  handle: string;
  name?: string | null;
  avatar?: string | null;
  /** True = the one-time 25-power signup grant receipt exists for this
   *  account (server-derived per request). Undefined = not yet resolved
   *  (db hiccup or pre-enrichment client refresh) — treat as unknown,
   *  never as unclaimed. */
  signupGrantClaimed?: boolean;
}

interface SessionCtxValue {
  user: SessionUser | null;
  /** Re-check /api/auth/me and adopt the result. Returns the identity it
   *  found (null = signed out) so callers can gate a flow on the FRESH
   *  state without waiting for the next render — covers logins that
   *  happened in another tab between renders. */
  refresh: () => Promise<SessionUser | null>;
}

const SessionCtx = createContext<SessionCtxValue>({
  user: null,
  refresh: async () => null,
});

/**
 * Server-seeded auth state: the root layout verifies the HMAC `ock_session`
 * cookie (fail-closed, httpOnly — the token itself never reaches JS) and
 * passes just the public identity down here. Consumers call useSession() at
 * first paint, so signed-in chrome renders in SSR HTML with zero flicker.
 */
export function SessionProvider({
  user,
  children,
}: {
  user: SessionUser | null;
  children: React.ReactNode;
}) {
  const [current, setCurrent] = useState<SessionUser | null>(user);
  const refresh = useCallback(async (): Promise<SessionUser | null> => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) return null;
      const data = (await res.json()) as { user: SessionUser | null };
      setCurrent(data.user ?? null);
      return data.user ?? null;
    } catch {
      return null; // offline — keep last known identity
    }
  }, []);
  return <SessionCtx.Provider value={{ user: current, refresh }}>{children}</SessionCtx.Provider>;
}

export function useSession(): SessionCtxValue {
  return useContext(SessionCtx);
}
