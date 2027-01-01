import { describe, expect, it } from "vitest";
import exercises from "../../data/exercises.json";
import data from "../../data/model.json";
import { model, sourceOf, sources } from "../../src/core/model";
import { peakLoad } from "../../src/core/score";
import type { Exercise } from "../../src/core/families";
import { exampleLog } from "../../src/example/log";

const NEWTON = 9.81;
const force = (family: string, site: "spine" | "hip" | "shin", kg: number, body: number) =>
  peakLoad(model, { family, weightKg: kg, reps: 1 }, site, body);

describe("the load table against the studies", () => {
  it("gives 6 to 10 body weights at the spine in a squat with 0.8 to 1.6 on the bar", () => {
    expect(force("squat", "spine", 0.8, 1)).toBeCloseTo(6, 5);
    expect(force("squat", "spine", 1.6, 1)).toBeCloseTo(10, 5);
  });
  it("finds about 3,200 N in a 16 kg swing with the lever model alone", () => {
    const newtons = force("swing", "spine", 16, 80) * 80 * NEWTON;
    expect(Math.abs(newtons / 3200 - 1)).toBeLessThan(0.1);
  });
  it("loads the hip 14 to 25% less than walking in a leg press at body weight", () => {
    const share = force("leg_press", "hip", 80, 80) / model.walking.hip;
    expect(share).toBeGreaterThan(0.75);
    expect(share).toBeLessThan(0.86);
  });
  it("loads the hip about half as much as walking in a 30 kg leg extension", () => {
    expect(force("leg_extension", "hip", 30, 86.8) / model.walking.hip).toBeCloseTo(0.42, 1);
  });
  it("puts a squat without weight below a walking step at the hip, and a lunge above", () => {
    expect(force("squat", "hip", 0, 80)).toBeLessThan(model.walking.hip);
    expect(force("lunge", "hip", 0, 80)).toBeGreaterThan(model.walking.hip);
  });
  it("comes out low at the hip in a heavy squat, next to a detailed model of powerlifters", () => {
    const bar = (15.5 - force("squat", "hip", 0, 1)) / (force("squat", "hip", 1, 1) - force("squat", "hip", 0, 1));
    expect(bar).toBeGreaterThan(4.5);
    expect(bar).toBeLessThan(5);
  });
  it("names a source for every line", () => {
    for (const [family, sites] of Object.entries(data.loads))
      for (const site of Object.keys(sites) as ("spine" | "hip" | "shin")[])
        expect(sourceOf(family, site)?.url, `${family} ${site}`).toBeTruthy();
    expect(sourceOf("light", "hip")).toBeUndefined();
    expect(sourceOf("leg_press", "hip")?.basis).toBe("studied");
    expect(sourceOf("deadlift", "hip")?.basis).toBe("lever");
    expect(Object.keys(sources).length).toBeGreaterThan(8);
  });
});

describe("the example log", () => {
  it("uses Hevy's own exercises", () => {
    const known = exercises as Record<string, Exercise>;
    for (const w of exampleLog(Date.UTC(2026, 11, 30)))
      for (const e of w.exercises) expect(known[e.exercise_template_id]?.title).toBe(e.title);
  });
});
