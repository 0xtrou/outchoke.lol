import type { TierKey } from "./types";

/** What each tier buys — fun outside, dead clear inside. Shared by the pump
 *  panel and the /how-it-works page. */
export const TIER_PERKS: Record<TierKey, string> = {
  spice: "boosts the total · sparks on stream",
  fire: "boosts the total more · fire burst",
  ice: "beefy boost · diamond rain",
  moon: "heavy boost · rocket + screen shake",
  king: "massive boost · gold storm + flash",
  whale: "the whole ocean moves · full whale takeover",
};
