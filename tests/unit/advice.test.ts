import { describe, expect, it } from "vitest";
import { lastStrong, oneChange, oneRepMax, weightForFive, type Lift } from "../../src/core/advice";
import type { NamedSession, NamedSet } from "../../src/core/convert";
import { DAY } from "../../src/core/score";
import type { ScoreModel } from "../../src/core/types";

const model: ScoreModel = {
  walking: { spine: 1, hip: 2, shin: 3 },
  loads: {
    squat: { hip: { body: 4, external: 4 }, spine: { body: 1, external: 5 } },
    leg_extension: { hip: { body: 0.5, external: 1 } },
    row: { spine: { body: 1.5, external: 4 } },
  },
};
const NOW = 100 * DAY;
const set = (family: string, kg: number, reps: number, more: Partial<NamedSet> = {}): NamedSet => ({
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
  it("proposes a lift the log holds, in the workout where the lifter used to do it", () => {
    const log = [
      day(50, "Legs", set("squat", 80, 5)),
      day(3, "Legs", set("leg_extension", 40, 12)),
      day(4, "Push", set("leg_extension", 40, 12)),
    ];
    const a = oneChange(model, log, "hip", 80, NOW)!;
    expect(a).toMatchObject({ workout: "Legs", before: 0, lift: { loggedKg: 75, last: NOW - 50 * DAY } });
    expect(Object.keys(a).sort()).toEqual(["after", "before", "lift", "site", "workout"]);
  });
  it("moves to another workout when the bone is already busy there", () => {
    const full = Array.from({ length: 8 }, () => set("squat", 80, 5));
    const log = [day(2, "Legs", ...full), day(4, "Push", set("leg_extension", 40, 12))];
    const a = oneChange(model, log, "hip", 80, NOW)!;
    expect(a.workout).toBe("Push");
    expect(a.after).toBeGreaterThan(a.before);
  });
  it("puts both dumbbells on the body and one in the log", () => {
    const log = [day(2, "Legs", set("squat", 60, 5, { loggedKg: 30 }))];
    expect(oneChange(model, log, "hip", 80, NOW)!.lift).toMatchObject({ loggedKg: 27.5, weightKg: 55 });
  });
  it("skips lifts that barely reach the bone, and uses a starter when the log has nothing better", () => {
    const starter: Lift = { template: "goblet", title: "Goblet Squat", family: "squat", loggedKg: 12, weightKg: 12 };
    const log = [day(3, "Machines", set("leg_extension", 40, 12))];
    expect(oneChange(model, log, "hip", 80, NOW)).toBeUndefined();
    expect(oneChange(model, log, "hip", 80, NOW, [starter])).toMatchObject({
      lift: starter,
      workout: "Machines",
      before: 0,
    });
  });
  it("forgets lifts older than four months, and has nothing to say without a workout this month", () => {
    const old = day(130, "Legs", set("squat", 100, 5));
    expect(oneChange(model, [old, day(3, "Push", set("leg_extension", 40, 12))], "hip", 80, NOW)).toBeUndefined();
    expect(oneChange(model, [day(40, "Legs", set("squat", 100, 5))], "hip", 80, NOW)).toBeUndefined();
  });
});

describe("the last strong set", () => {
  it("is the heaviest of the latest session that reached the bone, up to the chosen day", () => {
    const log = [
      day(30, "Legs", set("squat", 60, 8), set("squat", 90, 3)),
      day(3, "Legs", set("leg_extension", 50, 10)),
      day(-5, "Legs", set("squat", 90, 3)),
    ];
    expect(lastStrong(model, log, "hip", 80, NOW)).toMatchObject({ start: NOW - 30 * DAY, set: { loggedKg: 90 } });
    expect(lastStrong(model, [], "hip", 80, NOW)).toBeUndefined();
  });
});
