import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { isStrong, peakLoad, steps } from "../../src/core/score";
import type { LoadedSet, ScoreModel } from "../../src/core/types";

const model: ScoreModel = {
  walking: { spine: 1, hip: 2, shin: 3 },
  loads: {
    squat: { spine: { body: 1, external: 5 }, hip: { body: 4, external: 4 } },
    curl: { spine: { body: 0.5, external: 1 } },
  },
};
const set = (family: string, weightKg: number, reps = 5): LoadedSet => ({ family, weightKg, reps });

describe("the force on a bone", () => {
  it("adds the body's share and the bar's share", () => {
    expect(peakLoad(model, set("squat", 80), "hip", 80)).toBe(8);
    expect(peakLoad(model, set("squat", 40), "spine", 80)).toBe(3.5);
  });
  it("is counted in walking steps", () => {
    expect(steps(model, set("squat", 80), "hip", 80)).toBe(4);
    expect(steps(model, set("curl", 40), "spine", 80)).toBe(1);
  });
  it("is zero for an exercise that doesn't reach the bone, an unknown one, an empty set or a missing body weight", () => {
    expect(steps(model, set("curl", 20), "hip", 80)).toBe(0);
    expect(steps(model, set("juggling", 20), "hip", 80)).toBe(0);
    expect(steps(model, set("squat", 80, 0), "hip", 80)).toBe(0);
    expect(steps(model, set("squat", 80), "hip", 0)).toBe(0);
  });
  it("grows with the weight, never falls below the body's share, and doesn't change with the repetitions", () => {
    fc.assert(
      fc.property(fc.integer({ min: -20, max: 300 }), fc.integer({ min: 1, max: 30 }), (kg, reps) => {
        const here = steps(model, set("squat", kg, reps), "hip", 70);
        expect(here).toBeGreaterThanOrEqual(2);
        expect(steps(model, set("squat", Math.max(kg, 0) + 1, reps), "hip", 70)).toBeGreaterThan(here);
        expect(steps(model, set("squat", kg, reps + 1), "hip", 70)).toBe(here);
      }),
    );
  });
});

describe("a strong set", () => {
  it("is strong from what reads 2.0×, so the page never contradicts itself", () => {
    expect([1.94, 1.95, 1.99, 2, 3].map(isStrong)).toEqual([false, true, true, true, true]);
  });
});
