import type { NamedSession, NamedSet } from "./convert";
import { DAY, excess, sessionSignals, weeklySignal } from "./score";
import type { ScoreModel, Site } from "./types";

/** Weeks of training that show what a lifter can do today. */
const RECENT_DAYS = 120;
export const SETS = 3;
export const REPS = 5;

/** A set counts as strong when each repetition puts at least this much more force on the site than a walking step. */
export const STRONG_EXCESS = 1;

/** How much more a change is worth in the workout where the lifter already does that lift. */
const AT_HOME = 1.5;

export interface Lift {
  template: string;
  title: string;
  family: string;
  /** Weight to load, as the lifter logs it. */
  loggedKg: number;
  /** Weight on the body: both dumbbells. */
  weightKg: number;
  /** When it was last done, or nothing for a lift the log doesn't hold. */
  last?: number;
}

export interface Advice {
  site: Site;
  lift: Lift;
  /** Workout to add it to, by the name the lifter gave it. */
  workout: string;
  /** Weekly signal at the site now, and with the change made once a week. */
  before: number;
  after: number;
}

/** The one-repetition maximum a set points to (Epley), trusted up to 12 repetitions. */
export function oneRepMax(kg: number, reps: number): number {
  return reps <= 1 ? kg : kg * (1 + Math.min(reps, 12) / 30);
}

const roundDown = (kg: number, step: number): number => Math.floor(kg / step + 1e-9) * step;

/**
 * A weight for five repetitions that the log supports: 95% of the estimated five-repetition maximum, and never more than the
 * heaviest weight already lifted.
 */
export function weightForFive(sets: NamedSet[]): number {
  const best = Math.max(...sets.map((s) => oneRepMax(s.loggedKg, s.reps)));
  const heaviest = Math.max(...sets.map((s) => s.loggedKg));
  const target = Math.min((0.95 * best) / (1 + REPS / 30), heaviest);
  return roundDown(target, target >= 20 ? 2.5 : 1);
}

function knownLifts(sessions: NamedSession[], now: number): Lift[] {
  const byTemplate = new Map<string, { sets: NamedSet[]; last: number }>();
  for (const s of sessions) {
    if (s.start > now || s.start < now - RECENT_DAYS * DAY) continue;
    for (const set of s.sets) {
      if (set.loggedKg <= 0 || set.reps > 30) continue;
      const seen = byTemplate.get(set.template) ?? { sets: [], last: 0 };
      seen.sets.push(set);
      seen.last = Math.max(seen.last, s.start);
      byTemplate.set(set.template, seen);
    }
  }
  return [...byTemplate].flatMap(([template, { sets, last }]) => {
    const first = sets[0];
    const loggedKg = weightForFive(sets);
    if (!first || loggedKg <= 0) return [];
    return [
      {
        template,
        title: first.title,
        family: first.family,
        loggedKg,
        weightKg: loggedKg * (first.weightKg / first.loggedKg),
        last,
      },
    ];
  });
}

const asSet = (lift: Lift): NamedSet => ({
  title: lift.title,
  template: lift.template,
  family: lift.family,
  weightKg: lift.weightKg,
  loggedKg: lift.loggedKg,
  reps: REPS,
  warmup: false,
});

/**
 * The single addition that would do the most for a site: three sets of five of a lift the log already holds, in the workout where the
 * lifter used to do it, or else in the one of the last four weeks where it adds the most. A lift reaches the site strongly or it isn't
 * proposed; `starters` serve a log without one.
 */
export function oneChange(
  model: ScoreModel,
  sessions: NamedSession[],
  site: Site,
  bodyWeightKg: number,
  now: number,
  starters: Lift[] = [],
): Advice | undefined {
  const recent = sessions.filter((s) => s.start <= now && s.start > now - 28 * DAY);
  const signal = (list: NamedSession[]) => weeklySignal(sessionSignals(model, list, site, bodyWeightKg), now, 28);
  const strong = (lift: Lift) => excess(model, asSet(lift), site, bodyWeightKg) >= STRONG_EXCESS;
  const before = signal(sessions);
  const known = knownLifts(sessions, now).filter(strong);
  const lifts = known.length > 0 ? known : starters;

  const latest = new Map<string, NamedSession>();
  for (const s of recent) if (s.start >= (latest.get(s.title)?.start ?? 0)) latest.set(s.title, s);

  const home = (lift: Lift, workout: string) =>
    sessions.some((s) => s.title === workout && s.start <= now && s.sets.some((x) => x.template === lift.template));
  let best: (Advice & { worth: number }) | undefined;
  for (const lift of lifts)
    for (const s of latest.values()) {
      const added = { ...s, sets: [...s.sets, ...Array.from({ length: SETS }, () => asSet(lift))] };
      const gain = 4 * (signal(sessions.map((x) => (x === s ? added : x))) - before);
      const worth = gain * (home(lift, s.title) ? AT_HOME : 1);
      if (gain > 0 && (!best || worth > best.worth))
        best = { site, lift, workout: s.title, before, after: before + gain, worth };
    }
  return best && { site, lift: best.lift, workout: best.workout, before: best.before, after: best.after };
}

/** The last session with a strong set at a site. */
export function lastStrong(model: ScoreModel, sessions: NamedSession[], site: Site, bodyWeightKg: number, now: number) {
  let found: { start: number; set: NamedSet } | undefined;
  for (const s of sessions) {
    if (s.start > now || (found && s.start <= found.start)) continue;
    const reached = s.sets
      .map((set) => ({ set, e: excess(model, set, site, bodyWeightKg) }))
      .filter((x) => x.e >= STRONG_EXCESS)
      .sort((a, b) => b.e - a.e)[0];
    if (reached) found = { start: s.start, set: reached.set };
  }
  return found;
}
