import { describe, expect, it } from "vitest";
import { oneChange, oneRepMax, weightForFive, type Lift } from "../../src/core/advice";
import type { NamedSession, NamedSet } from "../../src/core/convert";
import { DAY } from "../../src/core/score";
import type { ScoreModel } from "../../src/core/types";

const model: ScoreModel = {
  walking: { spine: 1, hip: 2, shin: 3 },
  loads: {
    squat: { hip: { body: 2, external: 4 } },
    hinge: { hip: { body: 2, external: 5 } },
    leg_extension: { hip: { body: 0.5, external: 1 } },
  },
};
const NOW = 200 * DAY;
const set = (family: string, kg: number, reps = 5, more: Partial<NamedSet> = {}): NamedSet => ({
  title: family,
  template: family,
  family,
  weightKg: kg,
  loggedKg: kg,
  reps,
  warmup: false,
  ...more,
});
const day = (ago: number, title: string, ...sets: NamedSet[]): NamedSession => ({
  id: `${title}${ago}`,
  title,
  start: NOW - ago * DAY,
  sets,
});
const change = (log: NamedSession[], starter?: Lift) => oneChange(model, log, "hip", 80, NOW, starter);

describe("the weight to use", () => {
  it("follows the best recent set and never goes above the heaviest weight lifted", () => {
    expect(oneRepMax(100, 1)).toBe(100);
    expect(oneRepMax(60, 10)).toBe(80);
    expect(oneRepMax(60, 40)).toBe(oneRepMax(60, 12));
    expect(weightForFive([set("squat", 60, 10)])).toBe(60);
    expect(weightForFive([set("squat", 80, 5)])).toBe(75);
    expect(weightForFive([set("squat", 100, 1), set("squat", 60, 5)])).toBe(80);
    expect(weightForFive([set("squat", 13, 12)])).toBe(13);
  });
});

describe("the one change", () => {
  it("takes the lift that loads the bone hardest and puts it back in its own workout", () => {
    const log = [
      day(50, "Legs", set("squat", 80), set("hinge", 80)),
      day(3, "Legs", set("leg_extension", 40)),
      day(1, "Push", set("leg_extension", 40)),
    ];
    const a = change(log)!;
    expect(a).toMatchObject({ workout: "Legs", lift: { family: "hinge", loggedKg: 75, reps: 5 } });
    expect(a.steps).toBeCloseTo((2 + (5 * 75) / 80) / 2, 12);
  });
  it("uses the latest workout when the lift has no home this month", () => {
    const log = [
      day(50, "Old legs", set("squat", 80)),
      day(3, "Pull", set("leg_extension", 40)),
      day(1, "Push", set("leg_extension", 40)),
    ];
    expect(change(log)?.workout).toBe("Push");
  });
  it("puts both dumbbells on the body and one in the log", () => {
    expect(change([day(2, "Legs", set("squat", 60, 5, { loggedKg: 30 }))])?.lift).toMatchObject({
      loggedKg: 27.5,
      weightKg: 55,
    });
  });
  it("doesn't propose a lift that would stay under two steps, and uses the starter instead", () => {
    const starter: Lift = { template: "jump", title: "Box Jump", family: "squat", reps: 10, loggedKg: 0, weightKg: 0 };
    const log = [day(3, "Machines", set("leg_extension", 40, 12), set("squat", 20))];
    expect(change(log)).toBeUndefined();
    expect(change(log, starter)).toMatchObject({ lift: starter, workout: "Machines", steps: 1 });
  });
  it("forgets lifts older than four months, and has nothing to say to an empty log", () => {
    expect(change([day(130, "Legs", set("squat", 100)), day(3, "Push", set("leg_extension", 40))])).toBeUndefined();
    expect(change([])).toBeUndefined();
  });
  it("starts again from the latest workout after a month away", () => {
    expect(change([day(40, "Legs", set("squat", 100)), day(45, "Push", set("leg_extension", 40))])).toMatchObject({
      workout: "Legs",
      lift: { family: "squat" },
    });
  });
  it("knows a lift done without weight, at the reps it was done", () => {
    const jumps = { ...model, loads: { ...model.loads, jump: { hip: { body: 6, external: 4 } } } };
    const log = [day(5, "Legs", set("jump", 0, 20), set("jump", 0, 8))];
    expect(oneChange(jumps, log, "hip", 80, NOW)?.lift).toMatchObject({ family: "jump", reps: 10, loggedKg: 0 });
  });
});
