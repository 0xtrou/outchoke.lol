import { db, first, nowMs, run } from "./d1";
import { toStored } from "../power";

/**
 * Persistence for email sign-in + the daily POWER claim — ONE module with a
 * small typed interface so routes never touch SQL. Schema contract: docs/schema-auth-claims.md.
 *
 * Backed by D1 (migrations/0001_init.sql: auth_otp_codes, accounts, and
 * `receipts` grant rows). Atomicity rules:
 *   • attemptOtp increments attempts on the newest live code in the same
 *     statement that selects it (UPDATE … WHERE id = (SELECT …) RETURNING).
 *   • consumeOtp flips consumed_at only when still NULL — single use.
 *   • claimDaily relies on the unique index (sub, "daily:<day>") on grant
 *     receipts: two racing claims for the same account/day → exactly one
 *     row, the other is "dup".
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

type OtpDbRow = { id: number; code_hash: string; expires_at: number; attempts: number; consumed_at: number | null };

const d1AuthStore: AuthClaimsStore = {
  async issueOtp(email, codeHash, expiresAt, ipHash) {
    const now = nowMs();
    const d = db();
    // one transaction: older live codes die, the new one lands
    await d.batch([
      d.prepare(`UPDATE auth_otp_codes SET consumed_at = ? WHERE email = ? AND consumed_at IS NULL`).bind(now, email),
      d
        .prepare(`INSERT INTO auth_otp_codes (email, code_hash, expires_at, attempts, ip_hash) VALUES (?, ?, ?, 0, ?)`)
        .bind(email, codeHash, expiresAt, ipHash),
    ]);
  },

  async attemptOtp(email) {
    const r = await first<OtpDbRow>(
      `UPDATE auth_otp_codes SET attempts = attempts + 1
       WHERE id = (SELECT id FROM auth_otp_codes WHERE email = ? AND consumed_at IS NULL ORDER BY id DESC LIMIT 1)
       RETURNING id, code_hash, expires_at, attempts, consumed_at`,
      email
    );
    if (!r) return null;
    return {
      id: Number(r.id),
      codeHash: r.code_hash,
      expiresAt: Number(r.expires_at),
      attempts: Number(r.attempts),
      consumedAt: r.consumed_at == null ? null : Number(r.consumed_at),
    };
  },

  async consumeOtp(id) {
    const r = await first(
      `UPDATE auth_otp_codes SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL RETURNING id`,
      nowMs(),
      id
    );
    return r !== null;
  },

  async accountForEmail(email) {
    const find = () => first<Account>(`SELECT sub, email, handle FROM accounts WHERE email = ?`, email);
    const existing = await find();
    if (existing) {
      await run(`UPDATE accounts SET last_login_at = ? WHERE sub = ?`, nowMs(), existing.sub).catch(() => {});
      return existing;
    }
    for (let i = 0; i < 4; i++) {
      // email or handle already taken → no row; re-read decides which
      const made = await first<Account>(
        `INSERT INTO accounts (sub, email, handle, last_login_at) VALUES (?, ?, ?, ?)
         ON CONFLICT DO NOTHING RETURNING sub, email, handle`,
        `u_${hex(12)}`,
        email,
        `pumper_${hex(3)}`,
        nowMs()
      );
      if (made) return made;
      const raced = await find(); // email won by a parallel verify, or handle clash → retry
      if (raced) return raced;
    }
    throw new Error("[db:auth] account create: handle space exhausted");
  },

  async claimDaily(sub, day, power) {
    const r = await first<{ seq: number }>(
      `INSERT INTO receipts (kind, sub, dedupe, amount) VALUES ('grant', ?, ?, ?)
       ON CONFLICT DO NOTHING RETURNING seq`,
      sub,
      `daily:${day}`,
      toStored(power)
    );
    return r ? { ok: true, rid: Number(r.seq) } : { ok: false, dup: true };
  },

  async claimedOn(sub, day) {
    const r = await first(`SELECT 1 AS x FROM receipts WHERE kind = 'grant' AND sub = ? AND dedupe = ?`, sub, `daily:${day}`);
    return r !== null;
  },
};

export const authStore: AuthClaimsStore = d1AuthStore;
