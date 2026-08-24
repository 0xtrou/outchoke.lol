import type { TierKey } from "./types";

export interface TierFx {
  particles: number;
  size: [number, number]; // px min/max
  emojis: string[];
  rain?: number; // extra falling particles
  shake?: boolean;
  flash?: boolean;
  whale?: boolean;
}

/** TikTok-live-gift escalation. Money buys chaos. */
export const TIER_FX: Record<TierKey, TierFx> = {
  spice: { particles: 3, size: [26, 38], emojis: ["🌶️"] },
  fire: { particles: 7, size: [32, 50], emojis: ["🔥", "🔥", "✨"] },
  ice: { particles: 14, size: [38, 62], emojis: ["💎", "✨"], rain: 12 },
  moon: { particles: 12, size: [42, 70], emojis: ["🚀", "🔥", "⭐"], shake: true },
  king: {
    particles: 26,
    size: [48, 84],
    emojis: ["👑", "✨", "💛", "👑"],
    rain: 50,
    shake: true,
    flash: true,
  },
  whale: {
    particles: 60,
    size: [44, 88],
    emojis: ["🐋", "💦", "💎", "👑", "🫧"],
    rain: 70,
    shake: true,
    flash: true,
    whale: true,
  },
};

export const MAX_PARTICLES = 160;
