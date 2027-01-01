import { sourceOf } from "./model";
import { isStrong } from "./score";
import type { Hit, Reading } from "./reading";
import { SITES, type Site } from "./types";

/** Two lifts of the last 28 days, where the lighter one loads the bone more. */
export interface Surprise {
  site: Site;
  light: Hit;
  heavy: Hit;
}

/** How much heavier and how much weaker for the bone the second lift has to be, to be worth saying. */
const HEAVIER = 1.25;
const WEAKER = 1.15;
/** And the lighter one has to do more than a walk does. */
const LEAST = 1.2;

/**
 * Whether two forces can be set side by side. At the hip, the lever model finds less than detailed models of a squat do. So it may be the larger of the
 * two next to a measured force, and never the smaller.
 */
function comparable(light: Hit, heavy: Hit, site: Site): boolean {
  const [a, b] = [light, heavy].map((h) => sourceOf(h.set.family, site)?.basis === "lever");
  return site !== "hip" || a === b || !!a;
}
/** The lighter lift was worked out from levers, and the heavier one measured. */
export const mixed = ({ site, light, heavy }: Surprise): boolean =>
  sourceOf(light.set.family, site)?.basis === "lever" && sourceOf(heavy.set.family, site)?.basis === "studied";

/** The pair that a weight on the bar would never let you guess: far apart on the scale, and the other way round for the bone. */
export function surprise({ sites }: Reading): Surprise | undefined {
  let found: Surprise | undefined;
  let most = 0;
  for (const site of ["hip", "spine"] as const) {
    const lifts = sites[site].lifts.filter(
      (h) => h.set.weightKg > 0 && !h.set.guess && !h.set.seconds && !h.set.meters,
    );
    for (const light of lifts)
      for (const heavy of lifts) {
        const [weight, force] = [heavy.set.weightKg / light.set.weightKg, light.steps / heavy.steps];
        // Two dumbbells are written as one, so the logged numbers have to tell the same story.
        if (!comparable(light, heavy, site)) continue;
        if (light.steps < LEAST || weight < HEAVIER || force < WEAKER || heavy.set.loggedKg <= light.set.loggedKg)
          continue;
        const score = Math.log(weight) * Math.log(force);
        if (score > most) [found, most] = [{ site, light, heavy }, score];
      }
  }
  return found;
}

/** The set that loaded any bone the most, for a log without such a pair. */
export function hardest({ sites }: Reading): (Hit & { site: Site }) | undefined {
  const [best] = SITES.flatMap((site) => {
    const { best } = sites[site];
    return best && isStrong(best.steps) ? [{ ...best, site }] : [];
  }).sort((a, b) => b.steps - a.steps);
  return best;
}
