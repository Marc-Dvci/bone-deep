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
  it("puts a lift without a home where the bone already works a little", () => {
    const starter: Lift = { template: "jump", title: "Box Jump", family: "squat", reps: 10, loggedKg: 0, weightKg: 0 };
    const log = [day(1, "Push", set("bench", 60)), day(3, "Legs", set("leg_extension", 40))];
    expect(change(log, starter)).toMatchObject({ from: "new", workout: "Legs" });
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
    const log = [day(3, "Machines", set("leg_extension", 40, 12), set("squat", 12))];
    expect(change(log)).toBeUndefined();
    expect(change(log, starter)).toMatchObject({ lift: starter, workout: "Machines", steps: 1, from: "new" });
  });
  it("tells a beginner to build up their squat, and not to jump", () => {
    const starter: Lift = { template: "jump", title: "Box Jump", family: "squat", reps: 10, loggedKg: 0, weightKg: 0 };
    const a = change([day(3, "Legs", set("squat", 20, 8)), day(1, "Push", set("bench", 40))], starter);
    expect(a).toMatchObject({ from: "build", workout: "Legs", goal: 40, lift: { family: "squat", loggedKg: 20 } });
    expect(a!.steps).toBeGreaterThan(1.95);
  });
  it("starts lighter after seven weeks without training, and not when only that lift was left out", () => {
    const old = day(49, "Legs", set("squat", 120));
    expect(change([old, day(52, "Push", set("bench", 60))])).toMatchObject({
      from: "old",
      last: old.start,
      lift: { family: "squat", loggedKg: 90 },
    });
    expect(change([day(2, "Push", set("bench", 60)), old])).toMatchObject({
      from: "recent",
      lift: { loggedKg: 112.5 },
    });
  });
  it("brings back a lift of the past year at 80% of its weight, and says when it was", () => {
    const log = [
      day(200, "Legs", set("squat", 120)),
      day(150, "Legs", set("squat", 120)),
      day(3, "Push", set("leg_extension", 40)),
    ];
    const a = change(log)!;
    expect(a).toMatchObject({
      from: "old",
      last: NOW - 150 * DAY,
      workout: "Push",
      lift: { family: "squat", loggedKg: 90 },
    });
    // A lift they still do comes first, even when the old one was harder.
    expect(change([day(2, "Pull", set("hinge", 60)), ...log])).toMatchObject({
      from: "recent",
      lift: { family: "hinge" },
    });
  });
  it("forgets lifts older than a year, and has nothing to say to an empty log", () => {
    expect(change([day(380, "Legs", set("squat", 100)), day(3, "Push", set("leg_extension", 40))])).toBeUndefined();
    expect(change([])).toBeUndefined();
  });
  it("sends a runner out again, for as long as the last time, up to 20 minutes", () => {
    const runs = { ...model, loads: { ...model.loads, run: { hip: { body: 5.5, external: 0 } } } };
    const run = (seconds: number) => set("run", 0, (seconds / 60) * 80, { seconds, meters: seconds * 3 });
    const at = (ago: number, seconds: number) =>
      oneChange(runs, [day(ago, "Cardio", run(seconds)), day(1, "Push", set("leg_extension", 20))], "hip", 80, NOW);
    expect(at(40, 900)).toMatchObject({ from: "recent", lift: { family: "run", seconds: 900, meters: 2700 } });
    expect(at(40, 3600)?.lift).toMatchObject({ seconds: 1200, meters: 3600 });
    expect(at(200, 3600)).toMatchObject({ from: "old", lift: { seconds: 600, meters: 1800 } });
    expect(
      oneChange(runs, [day(5, "Cardio", set("run", 0, 800))], "hip", 80, NOW),
      "a run without a length",
    ).toBeUndefined();
  });
  it("puts a lift before a run, even a lift of some months ago", () => {
    const runs = { ...model, loads: { ...model.loads, run: { hip: { body: 5.5, external: 0 } } } };
    const log = [day(20, "Cardio", set("run", 0, 1600, { seconds: 1200 })), day(140, "Legs", set("hinge", 120))];
    expect(oneChange(runs, log, "hip", 80, NOW)).toMatchObject({
      from: "old",
      lift: { family: "hinge", loggedKg: 90 },
    });
  });
  it("never asks for more than 50 kg in each hand: such a weight was the two together", () => {
    const log = [day(2, "Legs", set("squat", 60, 8, { loggedKg: 30 }), set("squat", 80, 8, { loggedKg: 80 }))];
    expect(change(log)?.lift).toMatchObject({ loggedKg: 80, weightKg: 80 });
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
  it("asks for a little more on a lift that is nearly heavy enough", () => {
    // At 80 kg of body weight, a hinge is strong for the hip from 32 kg.
    const log = [day(2, "Legs", set("hinge", 30, 8))];
    expect(change(log)).toMatchObject({
      from: "more",
      workout: "Legs",
      goal: 32.5,
      lift: { family: "hinge", loggedKg: 30 },
    });
    expect(change(log)!.steps).toBeGreaterThan(1.95);
    expect(change([day(2, "Legs", set("hinge", 20, 8))])).toBeUndefined();
  });
  it("asks for tens on a calf raise, and never for heavy leg extensions", () => {
    const calves = { ...model, loads: { ...model.loads, calf_raise: { hip: { body: 4, external: 2 } } } };
    const log = [day(2, "Legs", set("calf_raise", 100, 10), set("leg_extension", 300, 5))];
    expect(oneChange(calves, log, "hip", 80, NOW)?.lift).toMatchObject({
      family: "calf_raise",
      reps: 10,
      loggedKg: 95,
    });
  });
  it("gives a run or a jump a day of its own when no workout reaches the bone", () => {
    const starter: Lift = { template: "jump", title: "Box Jump", family: "squat", reps: 5, loggedKg: 0, weightKg: 0 };
    const a = change([day(1, "Chest", set("bench", 60)), day(3, "Arms", set("curl", 20))], starter);
    expect(a).toMatchObject({ from: "new", workout: "" });
    expect(a?.session).toBeUndefined();
  });
  it("means the workout that holds the lift, when several have the same name", () => {
    const title = "Evening workout";
    const log = [day(1, title, set("bench", 60)), day(3, title, set("hinge", 80)), day(5, title, set("curl", 20))];
    expect(change(log)).toMatchObject({ workout: title, session: `${title}3` });
  });
});
