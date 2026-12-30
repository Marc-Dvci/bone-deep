import { SETS, type Lift } from "./advice";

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

/** The body that asks Hevy for a copy of a routine with the lift added at the start, while the legs and back are fresh. */
export function copyWithLift(routine: HevyRoutine, lift: Lift, title = `${routine.title} · Bone Deep`) {
  const added = {
    exercise_template_id: lift.template,
    superset_id: null,
    rest_seconds: REST_SECONDS,
    sets: Array.from({ length: SETS }, () =>
      sameSet({ type: "normal", weight_kg: lift.loggedKg || null, reps: lift.reps }),
    ),
  };
  const kept = routine.exercises.map((e) => ({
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
  return { routine: { title, folder_id: routine.folder_id ?? null, exercises: [added, ...kept] } };
}

/** The routine a workout came from, by its name. */
export function matching(routines: HevyRoutine[], workout: string): HevyRoutine | undefined {
  const name = workout.trim().toLowerCase();
  return routines.find((r) => r.title.trim().toLowerCase() === name);
}
