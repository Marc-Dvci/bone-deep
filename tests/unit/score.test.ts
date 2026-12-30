import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  DAY,
  excess,
  peakLoad,
  programmeSignal,
  recovery,
  sessionSignals,
  setSignals,
  tonnage,
  weeklySignal,
} from "../../src/core/score";
import type { LoadedSet, ScoreModel, Session } from "../../src/core/types";

const model: ScoreModel = {
  walking: { spine: 1, hip: 2, shin: 3, wrist: 0.1 },
  loads: {
    squat: { spine: { body: 1, external: 5 }, hip: { body: 4, external: 4 } },
    curl: { spine: { body: 0.5, external: 1 } },
  },
};
const set = (family: string, weightKg: number, reps: number): LoadedSet => ({ family, weightKg, reps });
const total = (sets: LoadedSet[]) => setSignals(model, sets, "hip", 80).reduce((t, s) => t + s.signal, 0);
const session = (id: string, start: number, ...sets: LoadedSet[]): Session => ({ id, start, sets });

describe("the force on a bone", () => {
  it("adds the body's share and the bar's share", () => {
    expect(peakLoad(model, set("squat", 80, 5), "hip", 80)).toBe(8);
    expect(peakLoad(model, set("squat", 40, 5), "spine", 80)).toBe(3.5);
  });
  it("is zero for an exercise that doesn't reach the bone, an unknown one, or a missing body weight", () => {
    expect(peakLoad(model, set("curl", 20, 10), "hip", 80)).toBe(0);
    expect(peakLoad(model, set("juggling", 20, 10), "hip", 80)).toBe(0);
    expect(peakLoad(model, set("squat", 80, 5), "hip", 0)).toBe(0);
  });
  it("counts only what goes beyond a walking step", () => {
    expect(excess(model, set("squat", 80, 5), "hip", 80)).toBe(3);
    expect(excess(model, set("curl", 10, 10), "spine", 80)).toBe(0);
  });
});

describe("a bone that stops listening", () => {
  it("scores one weight as excess × ln(N + 1), however the repetitions are split into sets", () => {
    const expected = 3 * Math.log(16);
    expect(total([set("squat", 80, 15)])).toBeCloseTo(expected, 12);
    expect(total([set("squat", 80, 5), set("squat", 80, 5), set("squat", 80, 5)])).toBeCloseTo(expected, 12);
  });
  it("gives every further set less than the one before", () => {
    const s = setSignals(model, Array(5).fill(set("squat", 80, 5)), "hip", 80).map((x) => x.signal);
    for (let i = 1; i < s.length; i++) expect(s[i]).toBeLessThan(s[i - 1]!);
  });
  it("counts the heaviest set first, so a lighter warm-up never takes its place", () => {
    const work = setSignals(model, [set("squat", 40, 10), set("squat", 100, 5)], "hip", 80);
    expect(work[0]).toMatchObject({ index: 1, reps: 5 });
    expect(work[0]!.signal).toBeCloseTo(excess(model, set("squat", 100, 5), "hip", 80) * Math.log(6), 12);
  });
  it("never loses signal when a set, a repetition or a kilo is added", () => {
    const sets = fc.array(
      fc.record({
        family: fc.constant("squat"),
        weightKg: fc.integer({ min: 0, max: 250 }),
        reps: fc.integer({ min: 1, max: 30 }),
      }),
      { minLength: 1, maxLength: 12 },
    );
    fc.assert(
      fc.property(sets, fc.integer({ min: 0, max: 250 }), (list, kg) => {
        const before = total(list);
        expect(total([...list, set("squat", kg, 5)])).toBeGreaterThanOrEqual(before);
        expect(total(list.map((s) => ({ ...s, reps: s.reps + 1 })))).toBeGreaterThan(before);
        expect(total(list.map((s) => ({ ...s, weightKg: s.weightKg + 1 })))).toBeGreaterThan(before);
      }),
    );
  });
  it("ignores empty and negative sets", () => {
    expect(total([set("squat", 80, 0), set("squat", 80, -4)])).toBe(0);
  });
});

describe("recovery between sessions", () => {
  it("is nothing at once, 74% after 8 hours and complete after two days", () => {
    expect(recovery(0)).toBe(0);
    expect(recovery(-3)).toBe(0);
    expect(recovery(8)).toBeCloseTo(0.736, 3);
    expect(recovery(48)).toBeGreaterThan(0.999);
  });
  it("makes two short sessions worth more than one long one", () => {
    const five = Array(3).fill(set("squat", 80, 5)) as LoadedSet[];
    const once = programmeSignal(model, [...five, ...five], 1, "hip", 80);
    const twice = programmeSignal(model, five, 2, "hip", 80);
    expect(twice / once).toBeGreaterThan(1.5);
  });
  it("counts from the last session that reached this bone, in time order", () => {
    const list = [
      session("c", 3 * 3_600_000, set("squat", 80, 5)),
      session("a", 0, set("squat", 80, 5)),
      session("b", 2 * 3_600_000, set("curl", 5, 10)),
    ];
    const s = sessionSignals(model, list, "hip", 80);
    expect(s.map((x) => x.id)).toEqual(["a", "c"]);
    expect(s[0]!.recovery).toBe(1);
    expect(s[1]!.recovery).toBeCloseTo(recovery(3), 12);
  });
});

describe("a week of signal", () => {
  const signals = [0, 7, 14, 21, 40].map((d) => ({ id: `${d}`, start: d * DAY, recovery: 1, sets: [], signal: 2 }));
  it("averages the last 28 days", () => {
    expect(weeklySignal(signals, 27 * DAY)).toBe(2);
  });
  it("includes the last moment and leaves out the first", () => {
    expect(weeklySignal(signals, 28 * DAY)).toBe(1.5);
    expect(weeklySignal(signals, 21 * DAY)).toBe(2);
  });
  it("is zero before any training", () => {
    expect(weeklySignal([], 0)).toBe(0);
    expect(programmeSignal(model, [set("squat", 80, 5)], 0, "hip", 80)).toBe(0);
  });
  it("differs from tonnage, which only multiplies", () => {
    const heavy = [set("squat", 100, 5)];
    const light = [set("squat", 25, 20)];
    expect(tonnage(heavy)).toBe(tonnage(light));
    expect(total(heavy)).toBeGreaterThan(total(light));
  });
});
