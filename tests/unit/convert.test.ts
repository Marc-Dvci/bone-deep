import { describe, expect, it } from "vitest";
import exercises from "../../data/exercises.json";
import { carried, cycles, gait, toSession } from "../../src/core/convert";
import { classify, type Exercise, classifyOwn } from "../../src/core/families";

describe("naming the load of an exercise", () => {
  it.each([
    ["Squat (Barbell)", "squat"],
    ["Bulgarian Split Squat", "lunge"],
    ["Hack Squat (Machine)", "hack_squat"],
    ["Goblet Squat", "front_squat"],
    ["Romanian Deadlift (Dumbbell)", "good_morning"],
    ["Deadlift High Pull", "olympic"],
    ["Upright Row (Barbell)", "light"],
    ["Bent Over Row (Barbell)", "row"],
    ["Seated Cable Row - V Grip (Cable)", "row_supported"],
    ["Seated Overhead Press (Barbell)", "press_seated"],
    ["Overhead Press (Barbell)", "press_standing"],
    ["Bench Dip", "dip"],
    ["Jump Rope", "hop"],
    ["Burpee Over the Bar", "hop"],
    ["Jumping Jack", "hop"],
    ["Sled Push", "none"],
    ["HIIT", "none"],
    ["Treadmill", "run"],
    ["Cycling", "none"],
    ["Bicep Curl (Cable)", "light"],
    ["my garage deadlift", "deadlift"],
    ["Something else", "light"],
  ])("%s is %s", (title, family) => expect(classify(title).family).toBe(family));

  it("counts two dumbbells where the lifter holds two, and one where they hold one", () => {
    expect(classify("Lunge (Dumbbell)")).toMatchObject({ implements: 2, oneLeg: true });
    expect(classify("Bulgarian Split Squat", "dumbbell").implements).toBe(2);
    expect(classify("Dumbbell Row").implements).toBeUndefined();
    expect(classify("Goblet Squat", "dumbbell").implements).toBeUndefined();
  });

  it("knows every built-in exercise by its ID, so the language of the app doesn't matter", () => {
    const known = exercises as Record<string, Exercise>;
    expect(Object.keys(known).length).toBeGreaterThan(440);
    expect(known["D04AC939"]).toMatchObject({ title: "Squat (Barbell)", family: "squat" });
    for (const e of Object.values(known)) expect(classify(e.title).family).toBe(e.family);
  });
});

describe("reading a set", () => {
  it("takes repetitions when there are any, and steps for walking, running, carrying and climbing", () => {
    expect(cycles("squat", { reps: 5, duration_seconds: 60 })).toBe(5);
    expect(cycles("run", { distance_meters: 2100 })).toBe(1000);
    expect(cycles("run", { duration_seconds: 600 })).toBe(800);
    expect(cycles("walk", { duration_seconds: 60 })).toBe(55);
    expect(cycles("hop", { duration_seconds: 60 })).toBe(60);
    expect(cycles("carry", { distance_meters: 26 })).toBe(20);
    expect(cycles("carry", { duration_seconds: 60 })).toBe(55);
    expect(cycles("stairs", { custom_metric: 200 })).toBe(100);
    expect(cycles("stairs", { duration_seconds: 60 })).toBe(30);
    expect(cycles("push_up", { duration_seconds: 45 })).toBe(1);
    expect(cycles("squat", {})).toBe(0);
  });
  it("calls a run a run from 7 km an hour, and a treadmill without a distance a walk", () => {
    const pace = (title: string, kmh?: number) =>
      gait(classify(title), { duration_seconds: 1800, ...(kmh ? { distance_meters: kmh * 500 } : {}) });
    expect([pace("Running", 10), pace("Treadmill", 9), pace("Running")]).toEqual(["run", "run", "run"]);
    expect([pace("Treadmill", 5), pace("Running", 6), pace("Treadmill")]).toEqual(["walk", "walk", "walk"]);
    expect(gait(classify("Squat (Barbell)"), { reps: 5 })).toBe("squat");
  });
  it("takes one dumbbell weight above 50 kg for the two together", () => {
    expect(carried(classify("Lunge (Dumbbell)"), { weight_kg: 50 })).toBe(100);
    expect(carried(classify("Lunge (Dumbbell)"), { weight_kg: 60 })).toBe(60);
  });
  it("adds both dumbbells and ignores a weight that helps", () => {
    expect(carried(classify("Lunge (Dumbbell)"), { weight_kg: 20 })).toBe(40);
    expect(carried(classify("Pull Up (Assisted)"), { weight_kg: 30 })).toBe(0);
    expect(carried(classify("Squat (Barbell)"), { weight_kg: null })).toBe(0);
  });
  it("turns a workout into a session, keeps what the lifter logged, and drops empty sets", () => {
    const s = toSession(
      {
        id: "w",
        start_time: "2026-12-01T10:00:00Z",
        exercises: [
          {
            title: "Fentes",
            exercise_template_id: "X",
            sets: [
              { type: "warmup", weight_kg: 10, reps: 8 },
              { weight_kg: 20, reps: 0 },
            ],
          },
        ],
      },
      () => ({ title: "Lunge (Dumbbell)", family: "lunge", implements: 2 }),
    );
    expect(s).toMatchObject({ id: "w", title: "", start: Date.UTC(2026, 11, 1, 10) });
    expect(s.sets).toEqual([
      { title: "Fentes", template: "X", family: "lunge", weightKg: 20, loggedKg: 10, reps: 8, warmup: true },
    ]);
  });
});

describe("an exercise that the lifter made", () => {
  it.each([
    ["Presse à cuisses", "leg_press"],
    ["Soulevé de terre", "deadlift"],
    ["Soulevé de terre roumain", "good_morning"],
    ["Fentes marchées", "lunge"],
    ["Sentadilla", "squat"],
    ["Sentadilla búlgara", "lunge"],
    ["Peso muerto rumano", "good_morning"],
    ["Prensa inclinada", "leg_press"],
    ["Remo con barra", "row"],
    ["Remo sentado en polea", "row_supported"],
    ["Agachamento livre", "squat"],
    ["Levantamento terra", "deadlift"],
    ["Stacco rumeno", "good_morning"],
    ["Kniebeuge", "squat"],
    ["Kreuzheben", "deadlift"],
    ["Wadenheben", "calf_raise"],
    ["Développé couché", "light"],
    ["Curl de bíceps", "light"],
    ["My box squat", "squat"],
  ])("%s is %s", (title, family) => {
    expect(classifyOwn(title)).toMatchObject({ title, family });
    expect(classifyOwn(title).guess).toBeUndefined();
  });
  it("is a guess from its muscle and equipment when its name says nothing", () => {
    expect(classifyOwn("The red one", "machine", "quadriceps")).toMatchObject({ family: "leg_press", guess: true });
    expect(classifyOwn("The red one", "machine", "chest")).toMatchObject({ family: "light" });
    expect(classifyOwn("The red one", "machine", "chest").guess).toBeUndefined();
  });
});
