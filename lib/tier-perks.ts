import type { TierKey } from "./types";

/** What each tier buys — fun outside, dead clear inside. Shared by the pump
 *  panel and the /how-it-works page. */
export const TIER_PERKS: Record<TierKey, string> = {
  spice: "+$1 to the total · 🌶️ sparks on stream",
  fire: "+$3 to the total · 🔥 fire burst",
  ice: "+$10 to the total · 💎 diamond rain",
  moon: "+$25 to the total · 🚀 rocket + screen shake",
  king: "+$100 to the total · 👑 gold storm + flash",
  whale: "+$500 to the total · 🐋 full whale takeover",
};
