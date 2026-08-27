/**
 * POWER economy config — the single currency of outchoke.lol.
 *
 * Unit rules (load-bearing, do not drift):
 *   • Every display number is integer PWR.
 *   • Storage keeps the legacy "cents-scale" integer everywhere (receipts
 *     `.payload.amountCents`, folds, chart history). PWR = stored ÷ 10,
 *     i.e. 1 PWR is worth what $0.10 was. Spends are multiples of 10 so the
 *     mapping is always lossless — old USD rows render as equal-value PWR.
 *   • A "band" is a POWER size class, never a price product. Polar sells
 *     exactly the six band powers through the pre-existing POLAR_PRODUCTS
 *     env mapping (keys are historical; they are NOT customer-facing words).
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
  /** buyable power for this band (also the smallest spend that maps into it) */
  power: number;
}

/** Size ladder — order IS the UI order (chips + top-up cards). */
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
 *  still final, still no refunds). */
export const CONFIRM_THRESHOLD_POWER = 1000;

export const CONFIRM_WORD = "final";

/** The once-per-account welcome claim. Claimable anytime, never expires.
 *  Display mirror of the server-side amount inside grant_signup_power — the
 *  DB rule is authoritative; keep this in step with it. */
export const SIGNUP_CLAIM_POWER = 100;

/** legacy helpers — some deep surfaces still speak "TierKey"; same union */
export type TierKey = BandKey;
