import type { Tier, TierKey } from "./types";

/**
 * Vote tiers. A tier's `amount` MUST match the price of the matching Polar
 * product (POLAR_PRODUCTS env). Order = gift-bar order.
 */
export const TIERS: Tier[] = [
  { key: "spice", icon: "spice", label: "SPICE", amount: 1 },
  { key: "fire", icon: "fire", label: "FIRE", amount: 3 },
  { key: "ice", icon: "ice", label: "ICE", amount: 10 },
  { key: "moon", icon: "moon", label: "MOON", amount: 25 },
  { key: "king", icon: "king", label: "KING", amount: 100 },
  { key: "whale", icon: "whale", label: "WHALE", amount: 500 },
];

export const MAX_TIER_AMOUNT = 500;

/** The whale security word — typing it is informed consent: pumps are final.
 *  Lives here (client-safe) so checkout UI never imports node:crypto. */
export const WHALE_WORD = "final";

export function tierByKey(key: string): Tier | undefined {
  return TIERS.find((t) => t.key === key);
}

export function tierByAmountCents(cents: number): TierKey {
  const usd = Math.round(cents / 100);
  let best: Tier = TIERS[0];
  for (const t of TIERS) if (usd >= t.amount) best = t;
  return best.key;
}
