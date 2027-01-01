import type { Exercise } from "./families";
import type { LoadedSet, Session } from "./types";

/** The parts of a Hevy workout that matter here. */
export interface HevySet {
  type?: string;
  weight_kg?: number | null;
  reps?: number | null;
  distance_meters?: number | null;
  duration_seconds?: number | null;
  custom_metric?: number | null;
}
export interface HevyWorkout {
  id: string;
  title?: string;
  start_time: string;
  exercises: { title: string; exercise_template_id: string; superset_id?: number | null; sets: HevySet[] }[];
}

/** Steps taken by one leg in a minute. */
const STEPS = { walk: 55, run: 80, hop: 60 } as const;
/** Metres covered by two steps, one of each leg. */
const STRIDE = { walk: 1.4, run: 2.1, carry: 1.3 } as const;

/** Loading cycles of a set on one limb. Exercises held or done for time count by the steps they take, or as one long effort. */
export function cycles(family: string, set: HevySet): number {
  const minutes = (set.duration_seconds ?? 0) / 60;
  const metres = set.distance_meters ?? 0;
  if (set.reps) return set.reps;
  if (family === "stairs") return (set.custom_metric ?? minutes * 60) / 2;
  if (family === "walk" || family === "run") return metres > 0 ? metres / STRIDE[family] : minutes * STEPS[family];
  if (family === "hop") return minutes * STEPS.hop;
  if (family === "carry") return metres > 0 ? metres / STRIDE.carry : minutes * STEPS.walk;
  return minutes > 0 ? 1 : 0;
}

/** Hevy asks for one dumbbell. Above this many kilograms, the lifter has written down the two together. */
export const ONE_DUMBBELL = 50;

/** Slower than this, in metres a second, feet leave the ground one at a time: 7 km an hour. */
const RUNNING = 7 / 3.6;

/** What a run or a treadmill really was. A treadmill without a distance may well have been a walk, so it counts as one. */
export function gait(exercise: Exercise, set: HevySet): string {
  if (exercise.family !== "run") return exercise.family;
  const { distance_meters: metres, duration_seconds: seconds } = set;
  if (metres && seconds) return metres / seconds < RUNNING ? "walk" : "run";
  return /treadmill/i.test(exercise.title) ? "walk" : "run";
}

/** Weight on the body in kilograms: both dumbbells, and nothing for a weight that helps. */
export function carried(exercise: Exercise, set: HevySet, together = false): number {
  if (exercise.assisted) return 0;
  const kg = Math.max(0, set.weight_kg ?? 0);
  return together || kg > ONE_DUMBBELL ? kg : kg * (exercise.implements ?? 1);
}

export interface NamedSet extends LoadedSet {
  /** Name of the exercise as the lifter sees it. */
  title: string;
  /** Hevy's exercise ID. */
  template: string;
  /** Weight as it was logged, in kilograms. */
  loggedKg: number;
  warmup: boolean;
  /** What it loads is a guess. */
  guess?: true;
  /** How long and how far, for a run. */
  seconds?: number;
  meters?: number;
}
export interface NamedSession extends Session {
  title: string;
  sets: NamedSet[];
}

export function toSession(workout: HevyWorkout, find: (template: string, title: string) => Exercise): NamedSession {
  const sets = workout.exercises.flatMap((e) => {
    const exercise = find(e.exercise_template_id, e.title);
    const together = e.sets.some((s) => (s.weight_kg ?? 0) > ONE_DUMBBELL);
    return e.sets.map((s) => ({
      title: e.title,
      template: e.exercise_template_id,
      family: gait(exercise, s),
      weightKg: carried(exercise, s, together),
      loggedKg: Math.max(0, s.weight_kg ?? 0),
      reps: cycles(gait(exercise, s), s),
      warmup: s.type === "warmup",
      ...(exercise.guess ? { guess: true as const } : {}),
      ...(s.duration_seconds ? { seconds: s.duration_seconds } : {}),
      ...(s.distance_meters ? { meters: s.distance_meters } : {}),
    }));
  });
  return {
    id: workout.id,
    title: workout.title ?? "",
    start: Date.parse(workout.start_time),
    sets: sets.filter((s) => s.reps > 0),
  };
}
