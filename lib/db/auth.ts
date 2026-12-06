import { call } from "../supabase";
import { toStored } from "../power";

/**
 * Persistence for email sign-in + the daily POWER claim — ONE module with a
 * small typed interface so the storage backend can be swapped (the D1 move)
 * without touching routes. Schema contract: docs/schema-auth-claims.md.
 *
 * The current implementation talks to Supabase REST tables directly
 * (`auth_otp_codes`, `accounts`, `receipts`). It is temporary: the tables in
 * the schema note are created by the D1 follow-up, not by a migration here.
 * Atomicity rules the backend MUST keep:
 *   • attemptOtp increments attempts on the newest live code in the same
 *     statement that reads it (compare-and-set on the old count here).
 *   • consumeOtp flips consumed_at only when still NULL — single use.
 *   • claimDaily relies on UNIQUE (grant id = "daily:<day>", sub): two racing
 *     claims for the same account/day → exactly one row, the other is "dup".
 */

export interface OtpRow {
  id: number;
  codeHash: string;
  expiresAt: number;
  attempts: number;
  consumedAt: number | null;
}

export interface Account {
  sub: string;
  email: string;
  handle: string;
}

export interface ClaimResult {
  ok: boolean;
  dup?: boolean;
  rid?: number;
}

export interface AuthClaimsStore {
  /** Store a fresh code for `email`; any older unconsumed codes for it die. */
  issueOtp(email: string, codeHash: string, expiresAt: number, ipHash: string): Promise<void>;
  /** Newest unconsumed code for `email`, with attempts already incremented. */
  attemptOtp(email: string): Promise<OtpRow | null>;
  /** Mark used. True only for the caller that flipped it (single use). */
  consumeOtp(id: number): Promise<boolean>;
  /** Find-or-create the account keyed by normalized email. */
  accountForEmail(email: string): Promise<Account>;
  /** Grant today's POWER once per (sub, claim day). */
  claimDaily(sub: string, day: string, power: number): Promise<ClaimResult>;
  /** Has this account claimed on `day` already? */
  claimedOn(sub: string, day: string): Promise<boolean>;
}

function hex(bytes: number): string {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

async function json<T>(res: Response, what: string): Promise<T> {
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`[db:auth] ${what}: ${res.status} ${detail.slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

const enc = encodeURIComponent;

type OtpDbRow = { id: number; code_hash: string; expires_at: string; attempts: number; consumed_at: string | null };

const supabaseAuthStore: AuthClaimsStore = {
  async issueOtp(email, codeHash, expiresAt, ipHash) {
    const now = new Date().toISOString();
    const sup = await call(`auth_otp_codes?email=eq.${enc(email)}&consumed_at=is.null`, {
      method: "PATCH",
      body: JSON.stringify({ consumed_at: now }),
      headers: { Prefer: "return=minimal" },
    });
    if (!sup.ok) throw new Error(`[db:auth] supersede: ${sup.status}`);
    const res = await call("auth_otp_codes", {
      method: "POST",
      body: JSON.stringify({
        email,
        code_hash: codeHash,
        expires_at: new Date(expiresAt).toISOString(),
        attempts: 0,
        ip_hash: ipHash,
      }),
      headers: { Prefer: "return=minimal" },
    });
    if (!res.ok) throw new Error(`[db:auth] issue: ${res.status}`);
  },

  async attemptOtp(email) {
    for (let i = 0; i < 3; i++) {
      const rows = await json<OtpDbRow[]>(
        await call(
          `auth_otp_codes?email=eq.${enc(email)}&consumed_at=is.null&order=id.desc&limit=1&select=id,code_hash,expires_at,attempts,consumed_at`,
          { method: "GET" }
        ),
        "read"
      );
      const r = rows[0];
      if (!r) return null;
      // compare-and-set: only wins if nobody else bumped it in between
      const bumped = await json<OtpDbRow[]>(
        await call(`auth_otp_codes?id=eq.${r.id}&attempts=eq.${r.attempts}&consumed_at=is.null`, {
          method: "PATCH",
          body: JSON.stringify({ attempts: r.attempts + 1 }),
          headers: { Prefer: "return=representation" },
        }),
        "attempt"
      );
      const b = bumped[0];
      if (b) {
        return {
          id: b.id,
          codeHash: b.code_hash,
          expiresAt: new Date(b.expires_at).getTime(),
          attempts: b.attempts,
          consumedAt: b.consumed_at ? new Date(b.consumed_at).getTime() : null,
        };
      }
    }
    return null;
  },

  async consumeOtp(id) {
    const rows = await json<unknown[]>(
      await call(`auth_otp_codes?id=eq.${id}&consumed_at=is.null`, {
        method: "PATCH",
        body: JSON.stringify({ consumed_at: new Date().toISOString() }),
        headers: { Prefer: "return=representation" },
      }),
      "consume"
    );
    return rows.length === 1;
  },

  async accountForEmail(email) {
    const find = async () =>
      (
        await json<Account[]>(
          await call(`accounts?email=eq.${enc(email)}&select=sub,email,handle&limit=1`, { method: "GET" }),
          "account read"
        )
      )[0] ?? null;
    const existing = await find();
    if (existing) {
      void call(`accounts?sub=eq.${enc(existing.sub)}`, {
        method: "PATCH",
        body: JSON.stringify({ last_login_at: new Date().toISOString() }),
        headers: { Prefer: "return=minimal" },
      }).catch(() => {});
      return existing;
    }
    for (let i = 0; i < 4; i++) {
      const res = await call("accounts", {
        method: "POST",
        body: JSON.stringify({ sub: `u_${hex(12)}`, email, handle: `pumper_${hex(3)}` }),
        headers: { Prefer: "return=representation" },
      });
      if (res.ok) return ((await res.json()) as Account[])[0];
      if (res.status !== 409) throw new Error(`[db:auth] account create: ${res.status}`);
      const raced = await find(); // email won by a parallel verify, or handle clash → retry
      if (raced) return raced;
    }
    throw new Error("[db:auth] account create: handle space exhausted");
  },

  async claimDaily(sub, day, power) {
    const res = await call("receipts", {
      method: "POST",
      body: JSON.stringify({
        kind: "grant",
        project_id: "",
        ip_hash: "",
        payload: { id: `daily:${day}`, sub, power: toStored(power) },
      }),
      headers: { Prefer: "return=representation" },
    });
    if (res.status === 409) return { ok: false, dup: true };
    const rows = await json<{ seq: number }[]>(res, "claim");
    return { ok: true, rid: Number(rows[0]?.seq) || undefined };
  },

  async claimedOn(sub, day) {
    const rows = await json<unknown[]>(
      await call(
        `receipts?kind=eq.grant&payload->>id=eq.${enc(`daily:${day}`)}&payload->>sub=eq.${enc(sub)}&select=seq&limit=1`,
        { method: "GET" }
      ),
      "claimed"
    );
    return rows.length > 0;
  },
};

export const authStore: AuthClaimsStore = supabaseAuthStore;
