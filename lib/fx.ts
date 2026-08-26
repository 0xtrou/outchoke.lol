import type { IconToken } from "./icons";
import type { TierKey } from "./types";

export interface TierFx {
  particles: number;
  size: [number, number]; // px min/max
  icons: IconToken[];
  rain?: number; // extra falling particles
  shake?: boolean;
  flash?: boolean;
  whale?: boolean;
}

/** TikTok-live-gift escalation. Money buys chaos. */
export const TIER_FX: Record<TierKey, TierFx> = {
  spice: { particles: 3, size: [26, 38], icons: ["spice"] },
  fire: { particles: 7, size: [32, 50], icons: ["fire", "spark"] },
  ice: { particles: 14, size: [38, 62], icons: ["ice", "spark"], rain: 12 },
  moon: { particles: 12, size: [42, 70], icons: ["moon", "fire", "spark"], shake: true },
  king: {
    particles: 26,
    size: [48, 84],
    icons: ["king", "spark"],
    rain: 50,
    shake: true,
    flash: true,
  },
  whale: {
    particles: 60,
    size: [44, 88],
    icons: ["whale", "ice", "king", "spark"],
    rain: 70,
    shake: true,
    flash: true,
    whale: true,
  },
};

export const MAX_PARTICLES = 160;
