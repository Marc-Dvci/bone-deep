import { SETS, type Lift } from "./advice";
import type { HevyWorkout } from "./convert";

/** A routine as Hevy returns it. */
export interface HevyRoutine {
  id: string;
  title: string;
  folder_id?: number | null;
  exercises: {
    index?: number;
    title: string;
    exercise_template_id: string;
    superset_id?: number | null;
    rest_seconds?: number | null;
    notes?: string | null;
    pinned_notes?: { content: string }[];
    sets: RoutineSet[];
  }[];
}
interface RoutineSet {
  index?: number;
  type: string;
  weight_kg?: number | null;
  reps?: number | null;
  distance_meters?: number | null;
  duration_seconds?: number | null;
  custom_metric?: number | null;
  rep_range?: { start?: number | null; end?: number | null } | null;
}

const REST_SECONDS = 180;

const sameSet = ({
  type,
  weight_kg,
  reps,
  distance_meters,
  duration_seconds,
  custom_metric,
  rep_range,
}: RoutineSet) => ({
  type,
  weight_kg: weight_kg ?? null,
  reps: reps ?? null,
  distance_meters: distance_meters ?? null,
  duration_seconds: duration_seconds ?? null,
  custom_metric: custom_metric ?? null,
  ...(rep_range ? { rep_range } : {}),
});

const MARK = " · Bone Deep";

/**
 * A copy of a routine with the lift at the start, while the legs and back are fresh. A routine that already holds the lift gets the new
 * working sets in its place, with the warm-ups, rest and notes it had.
 */
export function withLift(routine: HevyRoutine, lift: Lift): HevyRoutine {
  const old = routine.exercises.find((e) => e.exercise_template_id === lift.template);
  const others = routine.exercises.filter((e) => e !== old);
  const left = others.filter((e) => e.superset_id != null && e.superset_id === old?.superset_id);
  const added = {
    ...old,
    title: lift.title,
    exercise_template_id: lift.template,
    superset_id: null,
    rest_seconds: old?.rest_seconds ?? (lift.seconds || lift.meters ? null : REST_SECONDS),
    sets: [
      ...(old?.sets.filter((s) => s.type === "warmup") ?? []),
      ...(lift.seconds || lift.meters
        ? [{ type: "normal", duration_seconds: lift.seconds ?? null, distance_meters: lift.meters ?? null }]
        : Array.from({ length: SETS }, () => ({
            type: "normal",
            weight_kg: lift.loggedKg || null,
            reps: lift.reps,
          }))),
    ],
  };
  return {
    ...routine,
    title: routine.title.trim().replace(MARK, "") + MARK,
    // An exercise can't stay in a superset with nothing else in it.
    exercises: [added, ...others.map((e) => (left.length === 1 && e === left[0] ? { ...e, superset_id: null } : e))],
  };
}

/** The body that asks Hevy to add a routine. */
export function toBody(routine: HevyRoutine) {
  const exercises = routine.exercises.map((e) => ({
    exercise_template_id: e.exercise_template_id,
    superset_id: e.superset_id ?? null,
    rest_seconds: e.rest_seconds ?? null,
    ...(e.pinned_notes?.length
      ? { pinned_notes: e.pinned_notes.map(({ content }) => ({ content })) }
      : e.notes
        ? { notes: e.notes }
        : {}),
    sets: e.sets.map(sameSet),
  }));
  return { routine: { title: routine.title, folder_id: routine.folder_id ?? null, exercises } };
}

/** A workout as a routine to repeat, for people who log without routines. Notes written about that day stay out. */
export function fromWorkout(workout: HevyWorkout): HevyRoutine {
  const exercises = workout.exercises.map(({ title, exercise_template_id, superset_id, sets }) => ({
    title,
    exercise_template_id,
    superset_id: superset_id ?? null,
    sets: sets.map((s) => sameSet({ ...s, type: s.type ?? "normal" })),
  }));
  return { id: workout.id, title: workout.title?.trim() || "Workout", exercises };
}

/** The routine or workout with a given name. */
export function matching<T extends { title?: string }>(list: T[], workout: string): T | undefined {
  const name = workout.trim().toLowerCase();
  return list.find((r) => r.title?.trim().toLowerCase() === name);
}
