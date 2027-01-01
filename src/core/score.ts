import type { LoadedSet, ScoreModel, Site } from "./types";

export const DAY = 24 * 3_600_000;

/** Peak force on a site during one repetition, in body weights. Zero when the exercise doesn't reach it. */
export function peakLoad(model: ScoreModel, set: LoadedSet, site: Site, bodyWeightKg: number): number {
  const line = model.loads[set.family]?.[site];
  if (!line || bodyWeightKg <= 0) return 0;
  return line.body + (line.external * Math.max(0, set.weightKg)) / bodyWeightKg;
}

/** The same force counted in walking steps: 2 is twice what the site takes at each step of a walk. */
export function steps(model: ScoreModel, set: LoadedSet, site: Site, bodyWeightKg: number): number {
  return set.reps > 0 ? peakLoad(model, set, site, bodyWeightKg) / model.walking[site] : 0;
}

/** A set is strong for a bone when it takes at least twice the force of a walking step. */
export const STRONG = 2;
/** Compared as it is shown, to one decimal: what reads 2.0× is strong. */
export const isStrong = (n: number): boolean => Math.round(n * 10) / 10 >= STRONG;
