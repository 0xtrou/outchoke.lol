import type { LucideIcon } from "lucide-react";
import {
  Archive,
  BadgeDollarSign,
  Banana,
  Brain,
  ChartNoAxesColumnIncreasing,
  Crown,
  Diamond,
  Flag,
  Gamepad2,
  Gem,
  Hand,
  Heart,
  Landmark,
  Map,
  Medal,
  Package,
  Rocket,
  RotateCcw,
  Sparkles,
  Trophy,
  Wrench,
  Zap,
} from "lucide-react";

export const PROJECT_ICON_KEYS = [
  "archive",
  "badge-dollar",
  "banana",
  "brain",
  "chart",
  "crown",
  "diamond",
  "flag",
  "gamepad",
  "hand",
  "landmark",
  "map",
  "medal",
  "package",
  "rocket",
  "rotate",
  "sparkles",
  "trophy",
  "wand",
  "wrench",
] as const;

export type ProjectIconKey = (typeof PROJECT_ICON_KEYS)[number];
export type IconToken = ProjectIconKey | "spice" | "fire" | "ice" | "moon" | "king" | "whale" | "choke" | "heart" | "spark";

const PROJECT_ICON_BY_KEY: Record<ProjectIconKey, LucideIcon> = {
  archive: Archive,
  "badge-dollar": BadgeDollarSign,
  banana: Banana,
  brain: Brain,
  chart: ChartNoAxesColumnIncreasing,
  crown: Crown,
  diamond: Diamond,
  flag: Flag,
  gamepad: Gamepad2,
  hand: Hand,
  landmark: Landmark,
  map: Map,
  medal: Medal,
  package: Package,
  rocket: Rocket,
  rotate: RotateCcw,
  sparkles: Sparkles,
  trophy: Trophy,
  wand: Sparkles,
  wrench: Wrench,
};

const TOKEN_ICON: Record<Exclude<IconToken, ProjectIconKey>, LucideIcon> = {
  spice: Sparkles,
  fire: Zap,
  ice: Gem,
  moon: Rocket,
  king: Crown,
  whale: Landmark,
  choke: Hand,
  heart: Heart,
  spark: Sparkles,
};

export function projectIconKey(value: string | null | undefined): ProjectIconKey {
  if (value && value in PROJECT_ICON_BY_KEY) return value as ProjectIconKey;
  return "package";
}

export function projectIcon(value: string | null | undefined): LucideIcon {
  return PROJECT_ICON_BY_KEY[projectIconKey(value)];
}

export function iconForToken(token: IconToken): LucideIcon {
  return token in PROJECT_ICON_BY_KEY
    ? PROJECT_ICON_BY_KEY[token as ProjectIconKey]
    : TOKEN_ICON[token as Exclude<IconToken, ProjectIconKey>];
}

export const TIER_ICON_TOKENS: Record<"spice" | "fire" | "ice" | "moon" | "king" | "whale", IconToken> = {
  spice: "spice",
  fire: "fire",
  ice: "ice",
  moon: "moon",
  king: "king",
  whale: "whale",
};

export const FX_ICON_TOKENS = ["spice", "fire", "ice", "moon", "king", "whale", "spark", "heart", "choke"] as const satisfies readonly IconToken[];
