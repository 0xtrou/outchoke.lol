/**
 * POWER economy config — the single currency of outchoke.lol.
 *
 * Unit rules (load-bearing, do not drift):
 *   • Every display number is integer PWR.
 *   • Storage keeps the legacy "cents-scale" integer everywhere (receipts
 *     `.payload.amountCents`, folds, chart history). PWR = stored ÷ 10,
 *     i.e. 1 PWR is worth what $0.10 was. Spends are multiples of 10 so the
 *     mapping is always lossless — old USD rows render as equal-value PWR.
 *   • A "band" is a POWER size class for spend chips + FX, never a product.
 *   • POWER is free: the only way in is the daily claim (DAILY_CLAIM_POWER,
 *     once per account per Asia/Ho_Chi_Minh calendar day, enforced by the
 *     `claim_daily_power` RPC's unique (day, sub) grant id). No carry-over.
 */

import type { IconToken } from "./icons";

export const STORAGE_PER_POWER = 10;

/** stored (legacy cents-scale) → display PWR */
export function toPower(stored: number): number {
  return Math.round(stored / STORAGE_PER_POWER);
}

/** display PWR → stored scale for ledger writes */
export function toStored(power: number): number {
  return power * STORAGE_PER_POWER;
}

/** Deterministic thousands-grouping — safe for SSR, workers and OG satori. */
export function fmtInt(n: number): string {
  const s = String(Math.round(Math.abs(n)));
  const grouped = s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return n < 0 ? `-${grouped}` : grouped;
}

export type BandKey = "spice" | "fire" | "ice" | "moon" | "king" | "whale";

export interface PowerBand {
  key: BandKey;
  icon: IconToken;
  /** the smallest spend that maps into this band */
  power: number;
}

/** Size ladder — order IS the UI order (spend chips). */
export const BANDS: PowerBand[] = [
  { key: "spice", icon: "spice", power: 10 },
  { key: "fire", icon: "fire", power: 30 },
  { key: "ice", icon: "ice", power: 100 },
  { key: "moon", icon: "moon", power: 250 },
  { key: "king", icon: "king", power: 1000 },
  { key: "whale", icon: "whale", power: 5000 },
];

export function bandByKey(key: string): PowerBand | undefined {
  return BANDS.find((b) => b.key === key);
}

/** FX/receipt bucket for an arbitrary spend: the biggest band it fully covers. */
export function bandForPower(power: number): PowerBand {
  let best = BANDS[0];
  for (const b of BANDS) if (power >= b.power) best = b;
  return best;
}

export const MIN_SPEND_POWER = 10;
export const MAX_SPEND_POWER = 50000;
/** every pour is a multiple of this (keeps stored integers lossless) */
export const POWER_MULTIPLE = 5;

/** Spends at/above this need the typed confirmation word (informed consent —
 *  still final). */
export const CONFIRM_THRESHOLD_POWER = 1000;

export const CONFIRM_WORD = "final";

/** Free POWER every signed-in account can claim once per day. THE single
 *  source of the amount: /api/power/claim passes it to `claim_daily_power`
 *  (service-key only RPC, sanity-clamped server-side). Unclaimed days do not
 *  carry over. */
export const DAILY_CLAIM_POWER = 100;

/** The claim day turns over at 00:00 in this zone (UTC+7, no DST). The SQL
 *  side computes the same key with `now() at time zone 'Asia/Ho_Chi_Minh'`. */
export const CLAIM_TIME_ZONE = "Asia/Ho_Chi_Minh";
const CLAIM_UTC_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Claim-day key (YYYY-MM-DD in Asia/Ho_Chi_Minh) for an instant. */
export function claimDayKey(now: number | Date = Date.now()): string {
  const t = typeof now === "number" ? now : now.getTime();
  return new Date(t + CLAIM_UTC_OFFSET_MS).toISOString().slice(0, 10);
}

/** Epoch ms of the next 00:00 Asia/Ho_Chi_Minh after `now` (the next reset). */
export function nextClaimResetAt(now: number | Date = Date.now()): number {
  const t = typeof now === "number" ? now : now.getTime();
  const local = t + CLAIM_UTC_OFFSET_MS;
  return Math.floor(local / DAY_MS) * DAY_MS + DAY_MS - CLAIM_UTC_OFFSET_MS;
}

/** "5h 12m" / "12m" / "<1m" until the next reset — for claim buttons. */
export function fmtUntilReset(now: number | Date = Date.now()): string {
  const t = typeof now === "number" ? now : now.getTime();
  const mins = Math.max(0, Math.floor((nextClaimResetAt(t) - t) / 60000));
  if (mins < 1) return "<1m";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/** Claim is open when today's isn't taken — or the cached "claimed" state is
 *  from a day that already rolled over. */
export function canClaimNow(claimed: boolean, nextResetAt: number, now: number = Date.now()): boolean {
  return !claimed || (nextResetAt > 0 && now >= nextResetAt);
}

/** Reset moment as a fixed, unambiguous label (same on server + client). */
export const CLAIM_RESET_LABEL = "00:00 (UTC+7)";

/** legacy helpers — some deep surfaces still speak "TierKey"; same union */
export type TierKey = BandKey;
