import { describe, expect, it } from "vitest";
import type { Lift } from "../../src/core/advice";
import { copyWithLift, matching, type HevyRoutine } from "../../src/core/routine";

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
  const { exercises, ...rest } = copyWithLift(routine, lift).routine;
  it("starts with three sets of five of the new lift", () => {
    expect(rest).toEqual({ title: "Push  · Bone Deep", folder_id: 42 });
    expect(exercises[0]).toMatchObject({ exercise_template_id: "D04AC939", rest_seconds: 180 });
    expect(exercises[0]!.sets.map((s) => [s.weight_kg, s.reps])).toEqual([
      [60, 5],
      [60, 5],
      [60, 5],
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
    copyWithLift(routine, lift);
    expect(routine).toEqual(before);
  });
  it("comes from the routine with the workout's name", () => {
    expect(matching([routine], "push")?.id).toBe("r");
    expect(matching([routine], "Pull")).toBeUndefined();
    expect(copyWithLift({ id: "e", title: "Empty", exercises: [] }, lift).routine).toMatchObject({ folder_id: null });
  });
});
