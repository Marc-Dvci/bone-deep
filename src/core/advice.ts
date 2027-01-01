import { ONE_DUMBBELL, type NamedSession, type NamedSet } from "./convert";
import { WINDOW_DAYS } from "./reading";
import { DAY, isStrong, steps } from "./score";
import type { ScoreModel, Site } from "./types";

/** Days of training that show what a lifter can do today. */
const RECENT_DAYS = 120;
/** Days in which a lift is still one of theirs, at a lighter weight. */
const YEAR_DAYS = 365;
/** Share of the old weight to start again with. */
export const AGAIN = 0.8;
/** Longest run to propose, in seconds: for a runner, and for someone who starts again. */
const RUN = 1200;
const FIRST_RUN = 600;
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
  /** A run, as long or as far as the last one. */
  seconds?: number;
  meters?: number;
}

export interface Advice {
  site: Site;
  lift: Lift;
  /** Workout to add it to, by the name the lifter gave it. */
  workout: string;
  /** Force of the new sets on the bone, in walking steps. */
  steps: number;
  /** recent: a lift they do. old: one they haven't done for months, last done at `last`. new: nothing of theirs is enough. */
  from: "recent" | "old" | "new";
  last?: number;
}

/** The one-repetition maximum a set points to (Epley), trusted up to 12 repetitions. */
export function oneRepMax(kg: number, reps: number): number {
  return reps <= 1 ? kg : kg * (1 + Math.min(reps, 12) / 30);
}

/**
 * A weight for five repetitions that the log supports: 95% of the estimated five-repetition maximum, and never more than the
 * heaviest weight already lifted.
 */
export function weightForFive(sets: NamedSet[], share = 1): number {
  const best = Math.max(...sets.map((s) => oneRepMax(s.loggedKg, s.reps)));
  const heaviest = Math.max(...sets.map((s) => s.loggedKg));
  const target = share * Math.min((0.95 * best) / (1 + REPS / 30), heaviest);
  const step = target >= 20 ? 2.5 : 1;
  return Math.floor(target / step + 1e-9) * step;
}

interface Known extends Lift {
  last: number;
}

/** The lifts and runs of a stretch of the log, each as a set to do now. */
function knownLifts(sessions: NamedSession[], from: number, to: number, old = false): Known[] {
  const byTemplate = new Map<string, { sets: NamedSet[]; last: number }>();
  for (const s of sessions) {
    if (s.start > to || s.start < from) continue;
    for (const set of s.sets) {
      const seen = byTemplate.get(set.template);
      // The sessions come latest first.
      if (seen) seen.sets.push(set);
      else byTemplate.set(set.template, { sets: [set], last: s.start });
    }
  }
  return [...byTemplate].flatMap(([template, { sets: all, last }]): Known[] => {
    const [first] = all;
    if (!first) return [];
    const { title, family } = first;
    const sets = all.filter((s) => s.reps <= 30);
    if (sets.length === 0) {
      if (!first.seconds && !first.meters) return [];
      const less = first.seconds ? Math.min(1, (old ? FIRST_RUN : RUN) / first.seconds) : 1;
      const seconds = first.seconds && Math.round((first.seconds * less) / 60) * 60;
      const meters = first.meters && Math.round((first.meters * less) / 100) * 100;
      const run = { ...(seconds ? { seconds } : {}), ...(meters ? { meters } : {}) };
      return [{ template, title, family, reps: first.reps * less, loggedKg: 0, weightKg: 0, last, ...run }];
    }
    // Done without weight: the reps the lifter knows, ten at most.
    if (sets.every((s) => s.loggedKg <= 0))
      return [
        {
          template,
          title,
          family,
          reps: Math.min(10, Math.max(...sets.map((s) => s.reps))),
          loggedKg: 0,
          weightKg: 0,
          last,
        },
      ];
    const loggedKg = weightForFive(sets, old ? AGAIN : 1);
    if (loggedKg <= 0) return [];
    const loaded = sets.find((s) => s.loggedKg > 0) ?? first;
    const both = sets.some((s) => s.loggedKg > ONE_DUMBBELL) ? 1 : loaded.weightKg / loaded.loggedKg;
    return [{ template, title, family, reps: REPS, loggedKg, weightKg: loggedKg * both, last }];
  });
}

/**
 * The one change for a quiet bone: three sets of the lift that loads it hardest, among those the log already holds, at a weight the
 * log supports. It goes in the workout where the lifter used to do that lift, or else in the latest one. A lift that wouldn't be a
 * strong set isn't proposed. Then come the lifts of the past year, lighter than they were, and `starter` serves a log without one.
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
  const hardest = (lifts: Known[]) =>
    lifts.filter((lift) => isStrong(force(lift))).sort((a, b) => force(b) - force(a))[0];
  const isRun = (l: Known) => l.seconds !== undefined || l.meters !== undefined;
  const recently = knownLifts(past, now - RECENT_DAYS * DAY, now);
  const year = knownLifts(past, now - YEAR_DAYS * DAY, now - RECENT_DAYS * DAY, true);
  // In the gym, a lift comes before a run.
  const choices: [Advice["from"], Known | undefined][] = [
    ["recent", hardest(recently.filter((l) => !isRun(l)))],
    ["old", hardest(year.filter((l) => !isRun(l)))],
    ["recent", hardest(recently.filter(isRun))],
    ["old", hardest(year.filter(isRun))],
  ];
  const [from, known] = choices.find(([, l]) => l) ?? ["new", undefined];
  const lift: Lift | undefined = known ?? starter;
  if (!lift) return undefined;
  const homes = new Set(past.filter((s) => s.sets.some((x) => x.template === lift.template)).map((s) => s.title));
  // Without a home, it joins the latest workout that already loads this bone a little.
  const near = recent.find((s) => s.sets.some((x) => steps(model, x, site, bodyWeightKg) > 0));
  const workout = (recent.find((s) => homes.has(s.title)) ?? near ?? recent[0])?.title ?? "";
  return {
    site,
    lift,
    workout,
    steps: force(lift),
    from,
    ...(from === "old" && known ? { last: known.last } : {}),
  };
}
