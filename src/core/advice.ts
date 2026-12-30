import type { NamedSession, NamedSet } from "./convert";
import { WINDOW_DAYS } from "./reading";
import { DAY, steps, STRONG } from "./score";
import type { ScoreModel, Site } from "./types";

/** Days of training that show what a lifter can do today. */
const RECENT_DAYS = 120;
export const SETS = 3;
const REPS = 5;

export interface Lift {
  template: string;
  title: string;
  family: string;
  reps: number;
  /** Weight to load, as the lifter logs it. Zero for an exercise without weight. */
  loggedKg: number;
  /** Weight on the body: both dumbbells. */
  weightKg: number;
}

export interface Advice {
  site: Site;
  lift: Lift;
  /** Workout to add it to, by the name the lifter gave it. */
  workout: string;
  /** Force of the new sets on the bone, in walking steps. */
  steps: number;
}

/** The one-repetition maximum a set points to (Epley), trusted up to 12 repetitions. */
export function oneRepMax(kg: number, reps: number): number {
  return reps <= 1 ? kg : kg * (1 + Math.min(reps, 12) / 30);
}

/**
 * A weight for five repetitions that the log supports: 95% of the estimated five-repetition maximum, and never more than the
 * heaviest weight already lifted.
 */
export function weightForFive(sets: NamedSet[]): number {
  const best = Math.max(...sets.map((s) => oneRepMax(s.loggedKg, s.reps)));
  const heaviest = Math.max(...sets.map((s) => s.loggedKg));
  const target = Math.min((0.95 * best) / (1 + REPS / 30), heaviest);
  const step = target >= 20 ? 2.5 : 1;
  return Math.floor(target / step + 1e-9) * step;
}

function knownLifts(sessions: NamedSession[], now: number): Lift[] {
  const byTemplate = new Map<string, NamedSet[]>();
  for (const s of sessions) {
    if (s.start > now || s.start < now - RECENT_DAYS * DAY) continue;
    for (const set of s.sets)
      if (set.reps <= 30) byTemplate.set(set.template, [...(byTemplate.get(set.template) ?? []), set]);
  }
  return [...byTemplate].flatMap(([template, sets]) => {
    const [first] = sets;
    if (!first) return [];
    const { title, family } = first;
    // Done without weight: the reps the lifter knows, ten at most.
    if (sets.every((s) => s.loggedKg <= 0))
      return [
        { template, title, family, reps: Math.min(10, Math.max(...sets.map((s) => s.reps))), loggedKg: 0, weightKg: 0 },
      ];
    const loggedKg = weightForFive(sets);
    if (loggedKg <= 0) return [];
    const loaded = sets.find((s) => s.loggedKg > 0) ?? first;
    return [
      { template, title, family, reps: REPS, loggedKg, weightKg: loggedKg * (loaded.weightKg / loaded.loggedKg) },
    ];
  });
}

/**
 * The one change for a quiet bone: three sets of the lift that loads it hardest, among those the log already holds, at a weight the
 * log supports. It goes in the workout where the lifter used to do that lift, or else in the latest one. A lift that wouldn't be a
 * strong set isn't proposed; `starter` serves a log without one.
 */
export function oneChange(
  model: ScoreModel,
  sessions: NamedSession[],
  site: Site,
  bodyWeightKg: number,
  now: number,
  starter?: Lift,
): Advice | undefined {
  const past = sessions.filter((s) => s.start <= now).sort((a, b) => b.start - a.start);
  // After a month away, the latest workout is still where to start again.
  const recent = past.filter((s, i) => i === 0 || s.start > now - WINDOW_DAYS * DAY);
  if (recent.length === 0) return undefined;
  const force = (lift: Lift) => steps(model, lift, site, bodyWeightKg);
  const [best] = knownLifts(past, now)
    .filter((lift) => force(lift) >= STRONG)
    .sort((a, b) => force(b) - force(a));
  const lift = best ?? starter;
  if (!lift) return undefined;
  const homes = new Set(past.filter((s) => s.sets.some((x) => x.template === lift.template)).map((s) => s.title));
  const workout = (recent.find((s) => homes.has(s.title)) ?? recent[0])?.title ?? "";
  return { site, lift, workout, steps: force(lift) };
}
