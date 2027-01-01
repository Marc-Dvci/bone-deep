import { describe, expect, it } from "vitest";
import type { NamedSession, NamedSet } from "../../src/core/convert";
import { brightness, contrast, headline, levels, months, nextQuiet, read } from "../../src/core/reading";
import { DAY } from "../../src/core/score";
import type { ScoreModel } from "../../src/core/types";

const model: ScoreModel = {
  walking: { spine: 1, hip: 2, shin: 3 },
  loads: {
    squat: { hip: { body: 2, external: 4 }, spine: { body: 1, external: 3 } },
    row: { spine: { body: 1, external: 2 } },
    jump: { shin: { body: 7, external: 0 }, hip: { body: 5, external: 0 } },
  },
};
const NOW = Date.UTC(2026, 11, 30, 12);
const set = (family: string, kg: number, reps = 5): NamedSet => ({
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
const at = (log: NamedSession[], end = NOW) => read(model, log, 80, end);

describe("a reading", () => {
  it("keeps the hardest set of each lift in the last 28 days, hardest first", () => {
    const { spine, shin } = at([
      day(2, set("row", 40), set("row", 80, 3)),
      day(9, set("squat", 80), set("row", 60)),
      day(28, set("squat", 160)),
    ]).sites;
    expect(spine.lifts.map((h) => [h.set.family, h.set.loggedKg, h.steps])).toEqual([
      ["squat", 80, 4],
      ["row", 80, 3],
    ]);
    expect(spine.best).toBe(spine.lifts[0]);
    expect(shin).toEqual({ site: "shin", lifts: [], best: undefined, strong: undefined, most: 0 });
    expect(spine.most, "the whole log, not the last 28 days").toBe(7);
  });
  it("remembers the latest set of at least two steps, and the hardest of that day", () => {
    const { hip } = at([
      day(3, set("squat", 20)),
      day(40, set("squat", 40), set("squat", 60)),
      day(90, set("squat", 120)),
    ]).sites;
    expect(hip.best?.steps).toBe(1.5);
    expect(hip.strong).toMatchObject({ start: NOW - 40 * DAY, steps: 2.5 });
  });
  it("gives the same answer whatever the order of the log", () => {
    const log = [day(3, set("squat", 60)), day(40, set("squat", 80)), day(10, set("row", 50))];
    expect(at([...log].reverse())).toEqual(at(log));
  });
  it("can be made for any past day, without looking ahead", () => {
    const { hip } = at([day(60, set("squat", 80)), day(1, set("squat", 160))], NOW - 50 * DAY).sites;
    expect(hip.best?.set.loggedKg).toBe(80);
  });
});

describe("the sentence at the top", () => {
  const says = (...log: NamedSession[]) => headline(at(log), log);
  it("starts with the hips, then the spine, and leaves out shins that no lift ever reached", () => {
    expect(says()).toEqual({ kind: "empty" });
    expect(says(day(2, set("row", 80)))).toEqual({ kind: "never", site: "hip" });
    expect(says(day(2, set("jump", 0)))).toEqual({ kind: "never", site: "spine" });
    expect(says(day(2, set("squat", 80)))).toEqual({ kind: "all", shins: false });
    expect(says(day(2, set("squat", 80), set("jump", 0)))).toEqual({ kind: "all", shins: true });
    expect(says(day(2, set("squat", 80)), day(20, set("jump", 0)))).toMatchObject({ kind: "since", site: "shin" });
  });
  it("speaks up after two weeks without a strong set, not before", () => {
    const strong = (ago: number) => [day(ago, set("squat", 80), set("jump", 0)), day(1, set("row", 20))];
    expect(says(...strong(14))).toEqual({ kind: "since", site: "hip", start: NOW - 14 * DAY });
    expect(says(...strong(13))).toEqual({ kind: "all", shins: true });
  });
});

describe("the film", () => {
  it("leaves a bone grey up to a walking step and white from twelve", () => {
    expect([0, 1, 12, 20].map(brightness)).toEqual([0, 0, 1, 1]);
    expect(brightness(2.09)).toBeCloseTo(0.5);
  });
  it("shows a strong set at a glance on the small films", () => {
    const [, hip] = contrast(at([day(1, set("squat", 79))]));
    const [, weaker] = contrast(at([day(1, set("squat", 36))]));
    expect(hip).toBeGreaterThanOrEqual(0.8);
    expect(weaker).toBeLessThan(0.4);
  });
  it("lights each bone by its own set", () => {
    expect(levels(at([day(1, set("squat", 80))]))).toEqual([brightness(4), brightness(3), 0]);
  });
  it("has one frame for each month of the calendar, and one for now", () => {
    const list = months([day(70, set("squat", 80))], NOW);
    const shown = (ms: number) => new Date(ms).toLocaleDateString("en-GB");
    expect(list.map((m) => [shown(m.from + 1), shown(m.end)])).toEqual([
      ["01/10/2026", "31/10/2026"],
      ["01/11/2026", "30/11/2026"],
      // The 30th of December: 28 days would leave out the 1st and the 2nd.
      ["01/12/2026", "30/12/2026"],
    ]);
    const early = new Date(2027, 0, 5, 12).getTime();
    expect(months([], early)).toEqual([{ from: early - 28 * DAY, end: early }]);
    expect(months([day(3000, set("squat", 80))], NOW)).toHaveLength(24);
  });
  it("leaves no workout out, wherever it falls", () => {
    for (const now of [new Date(2027, 0, 1, 9), new Date(2027, 0, 30, 9), new Date(2026, 2, 31, 22)].map((d) => +d))
      for (let ago = 0; ago < 200; ago++) {
        const start = now - ago * DAY;
        const log = [{ id: "w", title: "", start, sets: [set("squat", 160)] }];
        const held = months([...log, { ...log[0]!, start: now - 300 * DAY }], now).filter(
          ({ from, end }) => read(model, log, 80, end, from).sites.hip.best,
        );
        expect(held.length, `${ago} days ago`).toBeGreaterThan(0);
      }
  });
  it("gives a month the sets of its first day: a deadlift of the 2nd of December is in December", () => {
    const start = new Date(2026, 11, 2, 18).getTime();
    const log = [{ id: "w", title: "", start, sets: [set("squat", 160)] }];
    const [december] = months(log, new Date(2027, 0, 1, 12).getTime());
    expect(read(model, log, 80, december!.end, december!.from).sites.hip.best?.set.loggedKg).toBe(160);
  });
});

describe("the bone that goes quiet next", () => {
  it("is the one whose last strong set is the oldest, two weeks after it", () => {
    const log = [day(9, set("squat", 160)), day(3, set("row", 200))];
    expect(nextQuiet(at(log))).toEqual({ site: "hip", on: NOW + 5 * DAY });
    expect(nextQuiet(at([day(1, set("row", 20))]))).toBeUndefined();
  });
});
