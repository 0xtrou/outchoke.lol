import type { Project, Totals } from "./types";

export interface SeedEntry {
  project: Project;
  totals: Totals;
}

/** Day-one seed disabled — all data purged 2026-08-29. */
export const MAX_PROJECTS = 96;
export const SEED: SeedEntry[] = [];
