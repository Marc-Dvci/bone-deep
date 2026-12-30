import { describe, expect, it } from "vitest";
import type { NamedSession, NamedSet } from "../../src/core/convert";
import { allSignals, brightness, headline, levels, monthEnds, read, reference } from "../../src/core/reading";
import { DAY } from "../../src/core/score";
import type { ScoreModel } from "../../src/core/types";

const model: ScoreModel = {
  walking: { spine: 1, hip: 2, shin: 3 },
  loads: {
    squat: { hip: { body: 4, external: 4 }, spine: { body: 1, external: 5 } },
    row: { spine: { body: 1.5, external: 4 } },
  },
};
const NOW = Date.UTC(2026, 11, 30, 12);
const set = (family: string, kg: number, reps: number): NamedSet => ({
  title: family,
  template: family,
  family,
  weightKg: kg,
  loggedKg: kg,
  reps,
  warmup: false,
});
const day = (ago: number, ...sets: NamedSet[]): NamedSession => ({
  id: `d${ago}`,
  title: "Day",
  start: NOW - ago * DAY,
  sets,
});
const five = (family: string, kg: number) => Array.from({ length: 5 }, () => set(family, kg, 5));
const trial = reference(model, { bodyWeightKg: 80, sessionsPerWeek: 2, sets: five("squat", 80) });
const at = (sessions: NamedSession[], end = NOW) =>
  read(model, trial, sessions, allSignals(model, sessions, 80), 80, end);

describe("a reading", () => {
  it("is 100% for the trial's own programme", () => {
    const month = [0, 3.5, 7, 10.5, 14, 17.5, 21, 24.5].map((d) => day(d, ...five("squat", 80)));
    const r = at(month);
    expect(r.sites.hip.level).toBeCloseTo(1, 2);
    expect(r.sites.spine.level).toBeCloseTo(1, 2);
    expect(headline(r, month)).toEqual({ kind: "both" });
    expect(levels(r)[1]).toBeCloseTo(1, 2);
  });
  it("says which exercises sent the signal, and when the last strong set was", () => {
    const log = [
      day(40, ...five("squat", 80)),
      day(10, ...five("row", 60)),
      day(3, set("row", 70, 5), set("squat", 40, 5)),
    ];
    const r = at(log);
    expect(r.sites.spine.from.map((f) => f.title)).toEqual(["row", "squat"]);
    expect(r.sites.spine.from.reduce((t, f) => t + f.share, 0)).toBeCloseTo(1, 12);
    expect(r.sites.spine.session?.id).toBe("d3");
    expect(r.sites.hip.last?.start).toBe(NOW - 3 * DAY);
    expect(r.sites.shin).toMatchObject({ level: 0, from: [], session: undefined, last: undefined });
  });
  it("can be made for any past day, without looking ahead", () => {
    const log = [day(60, ...five("squat", 80)), day(1, ...five("squat", 80))];
    const r = at(log, NOW - 50 * DAY);
    expect(r.sites.hip.last?.start).toBe(NOW - 60 * DAY);
    expect(r.sites.hip.level).toBeCloseTo(0.125, 2);
  });
});

describe("the sentence at the top", () => {
  it("speaks about the weaker of the two tested sites", () => {
    expect(headline(at([]), [])).toEqual({ kind: "empty" });
    const rows = [day(2, ...five("row", 60))];
    expect(headline(at(rows), rows)).toEqual({ kind: "never", site: "hip" });
    const since = [day(30, ...five("squat", 80)), day(2, ...five("row", 60))];
    expect(headline(at(since), since)).toEqual({ kind: "since", site: "hip", start: NOW - 30 * DAY });
    const some = [day(2, ...five("squat", 80), ...five("row", 60))];
    expect(headline(at(some), some)).toMatchObject({ kind: "level", site: "hip" });
  });
});

describe("the months", () => {
  it("end on the last moment of each month, from the first workout to today", () => {
    const ends = monthEnds([day(70, set("squat", 80, 5))], NOW);
    expect(ends.map((e) => new Date(e).toISOString().slice(0, 10))).toEqual(["2026-10-31", "2026-11-30", "2026-12-30"]);
    expect(monthEnds([day(3000, set("squat", 80, 5))], NOW)).toHaveLength(24);
    expect(monthEnds([], NOW)).toEqual([NOW]);
  });
  it("shows small signals and stops at full white", () => {
    expect(brightness(0.25)).toBe(0.5);
    expect(brightness(4)).toBe(1);
    expect(brightness(-1)).toBe(0);
  });
});
