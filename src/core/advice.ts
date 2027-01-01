import { ONE_DUMBBELL, type NamedSession, type NamedSet } from "./convert";
import { WINDOW_DAYS } from "./reading";
import { DAY, isStrong, steps, STRONG } from "./score";
import type { ScoreModel, Site } from "./types";

/** Days of training that show what a lifter can do today. */
const RECENT_DAYS = 120;
/** Days in which a lift is still one of theirs, at a lighter weight. */
const YEAR_DAYS = 365;
/** After this long without any training, every weight starts again lighter. */
const BREAK_DAYS = 42;
/** Share of the old weight to start again with. */
export const AGAIN = 0.8;
/** Longest run to propose, in seconds: for a runner, and for someone who starts again. */
const RUN = 1200;
const FIRST_RUN = 600;
export const SETS = 3;
const REPS = 5;
/** Nobody does heavy fives on these: calves get sets of ten, and a knee or a hip on a machine isn't loaded to its limit for the sake of a bone. */
const TEN = new Set(["calf_raise"]);
const NEVER = new Set(["leg_extension", "leg_curl", "calf_seated", "hip_abduction", "hip_adduction"]);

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
  /** Workout to add it to, by the name the lifter gave it. Empty when none of them suits it, and it gets a routine of its own. */
  workout: string;
  /** The latest workout of that name that fits. */
  session?: string;
  /** Force of the new sets on the bone, in walking steps. */
  steps: number;
  /**
   * recent: a lift they do. old: one they haven't done for weeks or months, last done at `last`. more: one they do, a little heavier. build: one they do, and a
   * weight for months from now. new: nothing of theirs is enough.
   */
  from: "recent" | "old" | "more" | "build" | "new";
  last?: number;
  /** The weight to work up to, as the lifter logs it. `steps` is the force at that weight. */
  goal?: number;
}

/** The one-repetition maximum a set points to (Epley), trusted up to 12 repetitions. */
export function oneRepMax(kg: number, reps: number): number {
  return reps <= 1 ? kg : kg * (1 + Math.min(reps, 12) / 30);
}

/**
 * A weight for five repetitions, or for more, that the log supports: 95% of the estimated maximum for them, and never more than the
 * heaviest weight already lifted.
 */
export function weightForFive(sets: NamedSet[], share = 1, reps = REPS): number {
  const best = Math.max(...sets.map((s) => oneRepMax(s.loggedKg, s.reps)));
  const heaviest = Math.max(...sets.map((s) => s.loggedKg));
  const target = share * Math.min((0.95 * best) / (1 + reps / 30), heaviest);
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
    if (NEVER.has(family)) return [];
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
    const reps = TEN.has(family) ? 10 : REPS;
    const loggedKg = weightForFive(sets, old ? AGAIN : 1, reps);
    if (loggedKg <= 0) return [];
    const loaded = sets.find((s) => s.loggedKg > 0) ?? first;
    const both = sets.some((s) => s.loggedKg > ONE_DUMBBELL) ? 1 : loaded.weightKg / loaded.loggedKg;
    return [{ template, title, family, reps, loggedKg, weightKg: loggedKg * both, last }];
  });
}

/** A lift is within reach when it takes this much more weight than the log supports today, and worth building up to until this much. */
const REACH = 1.25;
const BUILD = 2.5;
/** The lifts that people add weight to for months, and the most that is asked of them in the end, in body weights. */
const BUILT: Record<string, number> = {
  squat: 1.5,
  front_squat: 1.5,
  deadlift: 1.5,
  good_morning: 1.25,
  hip_thrust: 2,
  leg_press: 2.5,
};
/** The weight that would make a lift strong for a bone, as the lifter logs it. */
function weightFor(model: ScoreModel, lift: Known, site: Site, bodyWeightKg: number): number | undefined {
  const line = model.loads[lift.family]?.[site];
  if (!line || line.external <= 0 || lift.loggedKg <= 0) return undefined;
  const onBody = (((STRONG - 0.05) * model.walking[site] - line.body) * bodyWeightKg) / line.external;
  const logged = onBody / (lift.weightKg / lift.loggedKg);
  const step = logged >= 20 ? 2.5 : 1;
  return Math.ceil(logged / step - 1e-9) * step;
}

/**
 * The one change for a quiet bone: three sets of the lift that loads it hardest, among those the log already holds, at a weight the
 * log supports. It goes in the workout where the lifter used to do that lift, or else in the latest one that already loads the bone.
 * Then come the lifts of the past year, lighter than they were, a lift that is nearly heavy enough, a run, and a lift to build up over months. `starter` serves a log without one.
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
  const away = recent.every((s) => s.start < now - BREAK_DAYS * DAY);
  const recently = away ? [] : knownLifts(past, now - RECENT_DAYS * DAY, now);
  const year = knownLifts(past, now - YEAR_DAYS * DAY, away ? now : now - RECENT_DAYS * DAY, true);
  // In the gym, a lift comes before a run.
  const goals = (away ? year : recently)
    .flatMap((lift) => {
      const goal = weightFor(model, lift, site, bodyWeightKg);
      return goal && goal > lift.loggedKg ? [{ ...lift, goal }] : [];
    })
    .sort((a, b) => a.goal / a.loggedKg - b.goal / b.loggedKg);
  const near = goals.find((l) => l.goal <= REACH * l.loggedKg);
  const later = goals.find(
    (l) => l.goal <= BUILD * l.loggedKg && (l.goal * l.weightKg) / l.loggedKg <= (BUILT[l.family] ?? 0) * bodyWeightKg,
  );
  const choices: [Advice["from"], (Known & { goal?: number }) | undefined][] = [
    ["recent", hardest(recently.filter((l) => !isRun(l)))],
    ["old", hardest(year.filter((l) => !isRun(l)))],
    ["more", near],
    ["recent", hardest(recently.filter(isRun))],
    ["old", hardest(year.filter(isRun))],
    ["build", later],
  ];
  const [from, known] = choices.find(([, l]) => l) ?? ["new", undefined];
  const lift: Lift | undefined = known ?? starter;
  if (!lift) return undefined;
  const homes = new Set(past.filter((s) => s.sets.some((x) => x.template === lift.template)).map((s) => s.title));
  const does = (s: NamedSession) => s.sets.some((x) => x.template === lift.template);
  // Without a home, a lift joins the latest workout that already loads this bone. A run or a jump never lands on a chest day.
  const loads = (s: NamedSession) => s.sets.some((x) => steps(model, x, site, bodyWeightKg) > 0);
  const home =
    recent.find(does) ??
    recent.find((s) => homes.has(s.title)) ??
    (lift.seconds || lift.meters ? undefined : recent.find(loads)) ??
    past.find(does);
  const goal = known?.goal;
  const heavier = goal ? { ...lift, loggedKg: goal, weightKg: (goal * lift.weightKg) / lift.loggedKg } : lift;
  return {
    site,
    lift,
    workout: home?.title ?? "",
    ...(home ? { session: home.id } : {}),
    steps: force(heavier),
    from,
    ...(goal ? { goal } : {}),
    ...(from === "old" && known ? { last: known.last } : {}),
  };
}
