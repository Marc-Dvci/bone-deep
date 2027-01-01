import { describe, expect, it } from "vitest";
import type { Lift } from "../../src/core/advice";
import { fromWorkout, matching, toBody, withLift, type HevyRoutine } from "../../src/core/routine";

const lift: Lift = {
  template: "D04AC939",
  title: "Squat (Barbell)",
  family: "squat",
  reps: 5,
  loggedKg: 60,
  weightKg: 60,
};
const routine: HevyRoutine = {
  id: "r",
  title: "Push ",
  folder_id: 42,
  exercises: [
    {
      index: 0,
      title: "Bench Press (Barbell)",
      exercise_template_id: "79D0BB3A",
      superset_id: 1,
      rest_seconds: 90,
      notes: "old field",
      pinned_notes: [{ content: "Elbows tucked" }],
      sets: [
        { index: 0, type: "warmup", weight_kg: 40, reps: 10 },
        { index: 1, type: "normal", weight_kg: 70, reps: null, rep_range: { start: 6, end: 8 } },
      ],
    },
    { title: "Plank", exercise_template_id: "P", notes: "Breathe", sets: [{ type: "normal", duration_seconds: 60 }] },
  ],
};

describe("a copy of a routine", () => {
  const { exercises, ...rest } = toBody(withLift(routine, lift)).routine;
  it("starts with three sets of five of the new lift", () => {
    expect(rest).toEqual({ title: "Push · Bone Deep", folder_id: 42 });
    expect(exercises[0]).toMatchObject({ exercise_template_id: "D04AC939", rest_seconds: 180 });
    expect(exercises[0]!.sets.map((s) => [s.weight_kg, s.reps])).toEqual([
      [60, 5],
      [60, 5],
      [60, 5],
    ]);
  });
  it("starts with one set for a run, by its length", () => {
    const run: Lift = {
      template: "RUN",
      title: "Running",
      family: "run",
      reps: 800,
      loggedKg: 0,
      weightKg: 0,
      seconds: 600,
    };
    expect(toBody(withLift(routine, run)).routine.exercises[0]!.sets).toEqual([
      {
        type: "normal",
        weight_kg: null,
        reps: null,
        distance_meters: null,
        duration_seconds: 600,
        custom_metric: null,
      },
    ]);
  });
  it("keeps every exercise, set, superset, rest, range and note, in order", () => {
    expect(exercises.slice(1)).toEqual([
      {
        exercise_template_id: "79D0BB3A",
        superset_id: 1,
        rest_seconds: 90,
        pinned_notes: [{ content: "Elbows tucked" }],
        sets: [
          {
            type: "warmup",
            weight_kg: 40,
            reps: 10,
            distance_meters: null,
            duration_seconds: null,
            custom_metric: null,
          },
          {
            type: "normal",
            weight_kg: 70,
            reps: null,
            distance_meters: null,
            duration_seconds: null,
            custom_metric: null,
            rep_range: { start: 6, end: 8 },
          },
        ],
      },
      {
        exercise_template_id: "P",
        superset_id: null,
        rest_seconds: null,
        notes: "Breathe",
        sets: [
          {
            type: "normal",
            weight_kg: null,
            reps: null,
            distance_meters: null,
            duration_seconds: 60,
            custom_metric: null,
          },
        ],
      },
    ]);
  });
  it("leaves the original as it was", () => {
    const before = structuredClone(routine);
    withLift(routine, lift);
    expect(routine).toEqual(before);
  });
  it("comes from the routine with the workout's name", () => {
    expect(matching([routine], "push")?.id).toBe("r");
    expect(matching([routine], "Pull")).toBeUndefined();
    expect(toBody({ id: "e", title: "Empty", exercises: [] }).routine).toMatchObject({ folder_id: null });
  });
  it("puts the new sets in place of the old ones when the routine already holds the lift", () => {
    const bench = { ...lift, template: "79D0BB3A", title: "Bench Press (Barbell)" };
    const pair = [{ ...routine.exercises[0]! }, { ...routine.exercises[1]!, superset_id: 1 }];
    const copy = toBody(withLift({ ...routine, exercises: pair }, bench)).routine;
    expect(copy.exercises.map((e) => e.exercise_template_id)).toEqual(["79D0BB3A", "P"]);
    expect(copy.exercises[0]).toMatchObject({ rest_seconds: 90, pinned_notes: [{ content: "Elbows tucked" }] });
    expect(copy.exercises[0]!.sets.map((s) => [s.type, s.weight_kg, s.reps])).toEqual([
      ["warmup", 40, 10],
      ["normal", 60, 5],
      ["normal", 60, 5],
      ["normal", 60, 5],
    ]);
    expect(copy.exercises[1]!.superset_id).toBeNull();
  });
  it("keeps one mark in the name when a copy is copied", () => {
    expect(withLift(withLift(routine, lift), lift).title).toBe("Push · Bone Deep");
  });
  it("can start from a workout, without what was written about that day", () => {
    const start = { id: "w", start_time: "2026-12-29T17:30:00Z" };
    const done = { ...start, title: " Legs ", exercises: [{ ...routine.exercises[1]!, notes: "Knee felt odd" }] };
    const { title, exercises } = toBody(withLift(fromWorkout(done), lift)).routine;
    expect(title).toBe("Legs · Bone Deep");
    expect(exercises[1]).toMatchObject({ exercise_template_id: "P", sets: [{ type: "normal", duration_seconds: 60 }] });
    expect(exercises[1]).not.toHaveProperty("notes");
    expect(
      fromWorkout({ ...start, exercises: [{ title: "P", exercise_template_id: "P", sets: [{ reps: 3 }] }] }),
    ).toMatchObject({
      title: "Workout",
      exercises: [{ sets: [{ type: "normal", reps: 3 }] }],
    });
  });
});
