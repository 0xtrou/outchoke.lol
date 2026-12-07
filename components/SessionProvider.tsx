"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { BASE_PATH } from "@/lib/base-path";

export interface SessionUser {
  /** internal account id (`sub`) — analytics identity only, never rendered */
  id: string;
  /** public pseudonym used on opted-in receipts */
  handle: string;
  /** the signed-in address — only ever shown back to its owner */
  email: string;
}

export interface WalletState {
  /** display PWR (already ÷10 of ledger stored) */
  power: number;
  /** today's (Asia/Ho_Chi_Minh day) free claim already taken */
  claimed: boolean;
  /** epoch ms of the next 00:00 UTC+7 claim reset */
  nextResetAt: number;
}

interface SessionCtxValue {
  user: SessionUser | null;
  /** Re-check /api/auth/me and adopt the result. Returns the identity it
   *  found (null = signed out) so callers can gate a flow on the FRESH
   *  state without waiting for the next render — covers logins that
   *  happened in another tab between renders. */
  refresh: () => Promise<SessionUser | null>;
  /** Session wallet mirror for chrome display. Null = unknown/signed out.
   *  Wallet ops are ledger-private (no SSE), so this updates only when a
   *  surface that MADE a change patches it, or refreshWallet() re-reads. */
  wallet: WalletState | null;
  /** Re-read /api/power/balance — the ledger is truth. */
  refreshWallet: () => Promise<WalletState | null>;
  /** Optimistic local write after a confirmed action (claim pour, pump
   *  spend). Accepts a value or an updater. */
  patchWallet: (
    value: WalletState | null | ((prev: WalletState | null) => WalletState | null)
  ) => void;
}

const SessionCtx = createContext<SessionCtxValue>({
  user: null,
  refresh: async () => null,
  wallet: null,
  refreshWallet: async () => null,
  patchWallet: () => {},
});

/**
 * Server-seeded auth state: the root layout verifies the HMAC `ock_session`
 * cookie (fail-closed, httpOnly — the token itself never reaches JS) and
 * passes just the public identity down here. Consumers call useSession() at
 * first paint, so signed-in chrome renders in SSR HTML with zero flicker.
 */
export function SessionProvider({
  user,
  initialWallet = null,
  children,
}: {
  user: SessionUser | null;
  initialWallet?: WalletState | null;
  children: React.ReactNode;
}) {
  const [current, setCurrent] = useState<SessionUser | null>(user);
  const [wallet, setWallet] = useState<WalletState | null>(user ? initialWallet : null);
  const refresh = useCallback(async (): Promise<SessionUser | null> => {
    try {
      const res = await fetch(BASE_PATH + "/api/auth/me", { cache: "no-store" });
      if (!res.ok) return null;
      const data = (await res.json()) as { user: SessionUser | null };
      setCurrent(data.user ?? null);
      return data.user ?? null;
    } catch {
      return null; // offline — keep last known identity
    }
  }, []);
  const refreshWallet = useCallback(async (): Promise<WalletState | null> => {
    try {
      const res = await fetch(BASE_PATH + "/api/power/balance", { cache: "no-store" });
      if (!res.ok) return null;
      const w = (await res.json()) as { power?: number; claimed?: boolean; nextResetAt?: number };
      if (typeof w.power !== "number") return null;
      const next = { power: w.power, claimed: Boolean(w.claimed), nextResetAt: Number(w.nextResetAt) || 0 };
      setWallet(next);
      return next;
    } catch {
      return null; // offline — keep last known balance
    }
  }, []);
  const patchWallet = useCallback(
    (value: WalletState | null | ((prev: WalletState | null) => WalletState | null)) => {
      setWallet(value);
    },
    []
  );
  // Signed-in chrome (sidebar balance chip) needs a balance without waiting
  // for the pump sheet to open. Signed out → nothing to mirror.
  useEffect(() => {
    if (current) void refreshWallet();
    else setWallet(null);
  }, [current, refreshWallet]);
  return <SessionCtx.Provider value={{ user: current, refresh, wallet, refreshWallet, patchWallet }}>{children}</SessionCtx.Provider>;
}

export function useSession(): SessionCtxValue {
  return useContext(SessionCtx);
}
