import { describe, expect, it } from "vitest";
import { hardestText, surpriseText } from "../../src/app/words";
import type { NamedSession, NamedSet } from "../../src/core/convert";
import { model } from "../../src/core/model";
import { read } from "../../src/core/reading";
import { DAY } from "../../src/core/score";
import { hardest, mixed, surprise } from "../../src/core/surprise";

const NOW = Date.UTC(2026, 11, 30, 12);
const set = (title: string, family: string, kg: number, more: Partial<NamedSet> = {}): NamedSet => ({
  title,
  template: title,
  family,
  weightKg: kg,
  loggedKg: kg,
  reps: 8,
  warmup: false,
  ...more,
});
const log = (...sets: NamedSet[]): NamedSession[] => [{ id: "w", title: "Day", start: NOW - DAY, sets }];
const at = (...sets: NamedSet[]) => read(model, log(...sets), 80, NOW);

const ROW = set("Bent Over Row (Barbell)", "row", 60);
const PRESS = set("Leg Press (Machine)", "leg_press", 140);
const SQUAT = set("Squat (Barbell)", "squat", 100);

describe("what the bar doesn't tell", () => {
  it("is a lighter lift that loads a bone more than a heavier one", () => {
    const found = surprise(at(ROW, PRESS, SQUAT))!;
    expect(found.light.steps).toBeGreaterThan(found.heavy.steps * 1.15);
    expect(found.light.set.loggedKg * 1.25).toBeLessThanOrEqual(found.heavy.set.loggedKg);
    expect(surpriseText(surprise(at(ROW, PRESS))!, "kg")).toBe(
      "Your 60 kg Bent Over Row loads your hips more than your 140 kg Leg Press.",
    );
    expect(surpriseText(surprise(at(ROW, PRESS))!, "kg", true)).toContain("loaded your hips");
  });
  it("names a machine squat for what it is", () => {
    const machine = set("Squat (Machine)", "hack_squat", 290);
    const hinge = set("Romanian Deadlift (Dumbbell)", "good_morning", 60, { loggedKg: 30 });
    expect(surpriseText(surprise(at(machine, hinge))!, "kg")).toBe(
      "Your 30 kg Romanian Deadlift (Dumbbell) loads your lower spine more than your 290 kg Squat (Machine).",
    );
  });
  it("sets a calculated force against a measured one only on the safe side", () => {
    expect(mixed(surprise(at(ROW, PRESS))!)).toBe(true);
    // Measured and larger, next to a calculated one that is known to be low: no such pair.
    const curl = set("Seated Leg Curl (Machine)", "leg_curl", 100);
    const front = set("Hack Squat (Machine)", "hack_squat", 130);
    const found = surprise(at(curl, front));
    expect(curl.weightKg * 1.25).toBeLessThanOrEqual(front.weightKg);
    expect(found?.site).not.toBe("hip");
  });
  it("is nothing when the heavier lift also loads the bone more", () => {
    expect(surprise(at(set("Deadlift (Barbell)", "deadlift", 240), SQUAT))).toBeUndefined();
    expect(surprise(at())).toBeUndefined();
  });
  it("never rests on a guess, nor on lifts that do less than a walk", () => {
    expect(surprise(at({ ...ROW, guess: true }, PRESS))).toBeUndefined();
    expect(surprise(at(set("Leg Curl", "leg_curl", 30), set("Leg Extension", "leg_extension", 45)))).toBeUndefined();
  });
  it("leaves its place to the hardest set of the month", () => {
    const top = hardest(at(set("Deadlift (Barbell)", "deadlift", 240), SQUAT))!;
    expect(top.site).toBe("spine");
    expect(hardestText(top, "kg")).toMatch(
      /^Your 240 kg Deadlift puts \d+\.\d× the force of a step on your lower spine\.$/,
    );
    expect(hardest(at(PRESS))).toBeUndefined();
  });
});
