/**
 * Runs the programmes of published bone trials through the score: node scripts/score_trials.ts
 *
 * data/trials.json holds what each trial prescribed and measured. Weights are a share of the one-repetition maximum, converted with
 * the strength table of data/model.json, which is the same for every trial.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { programmeSignal, tonnage } from "../src/core/score.ts";
import type { LoadedSet, LoadTable, ScoreModel, Site } from "../src/core/types.ts";

type Tested = "spine" | "hip";
interface Arm {
  name: string;
  control?: boolean;
  sessionsPerWeek: number;
  /** [family, repetitions per session, share of the one-repetition maximum] */
  lifts: [string, number, number][];
  /** Change in bone density, in percent. */
  change: Partial<Record<Tested, number>>;
}
interface Trial {
  trial: string;
  url: string;
  group: string;
  months: number;
  arms: Arm[];
  /** Pairs of programmes the trial itself found different at a site: [better, worse]. */
  better?: Partial<Record<Tested, [string, string][]>>;
}

const data = JSON.parse(readFileSync("data/model.json", "utf8")) as {
  walking: Record<Site, number>;
  loads: LoadTable;
  strength: { oneRepMax: Record<string, number>; group: Record<string, number> };
};
const model: ScoreModel = { walking: data.walking, loads: data.loads };
const trials = JSON.parse(readFileSync("data/trials.json", "utf8")) as Trial[];

/** Weights in body weights: the score only uses their ratio. */
const setsOf = (arm: Arm, group: string): LoadedSet[] =>
  arm.lifts.map(([family, reps, share]) => ({
    family,
    reps,
    weightKg: share * (data.strength.oneRepMax[family] ?? 0) * (data.strength.group[group] ?? 1),
  }));

const rank = (x: number[]): number[] => {
  const sorted = x.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const out = Array<number>(x.length).fill(0);
  for (let i = 0; i < sorted.length;) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1]?.[0] === sorted[i]?.[0]) j++;
    for (let k = i; k <= j; k++) out[sorted[k]?.[1] ?? 0] = (i + j) / 2;
    i = j + 1;
  }
  return out;
};
const pearson = (a: number[], b: number[]): number => {
  const mean = (x: number[]) => x.reduce((s, v) => s + v, 0) / x.length;
  const [p, q] = [mean(a), mean(b)];
  const sum = (f: (i: number) => number) => a.reduce((s, _, i) => s + f(i), 0);
  return (
    sum((i) => ((a[i] ?? 0) - p) * ((b[i] ?? 0) - q)) /
    Math.sqrt(sum((i) => ((a[i] ?? 0) - p) ** 2) * sum((i) => ((b[i] ?? 0) - q) ** 2))
  );
};
export const spearman = (a: number[], b: number[]): number => pearson(rank(a), rank(b));

const rows = trials.flatMap((t) => {
  const control = t.arms.find((a) => a.control);
  return t.arms
    .filter((a) => !a.control)
    .map((a) => {
      const sets = setsOf(a, t.group);
      const at = (site: Tested) => {
        const [mine, theirs] = [a.change[site], control?.change[site]];
        return {
          signal: programmeSignal(model, sets, a.sessionsPerWeek, site, 1),
          gain: mine === undefined || theirs === undefined ? undefined : mine - theirs,
        };
      };
      return {
        trial: t.trial,
        arm: a.name,
        spine: at("spine"),
        hip: at("hip"),
        tonnage: tonnage(sets) * a.sessionsPerWeek,
      };
    });
});

const report: Record<string, unknown> = {};
for (const site of ["spine", "hip"] as const) {
  const known = rows.filter((r) => r[site].gain !== undefined);
  const gains = known.map((r) => r[site].gain ?? 0);
  let right = 0;
  let rightTonnage = 0;
  const pairs = trials.flatMap((t) => (t.better?.[site] ?? []).map(([a, b]) => [t.trial, a, b] as const));
  for (const [trial, a, b] of pairs) {
    const find = (arm: string) => {
      const row = rows.find((r) => r.trial === trial && r.arm === arm);
      if (!row) throw new Error(`${trial}: no arm ${arm}`);
      return row;
    };
    const [x, y] = [find(a), find(b)];
    if (x[site].signal > y[site].signal) right++;
    if (x.tonnage > y.tonnage) rightTonnage++;
  }
  report[site] = {
    programmes: known.length,
    spearman: Number(
      spearman(
        known.map((r) => r[site].signal),
        gains,
      ).toFixed(2),
    ),
    spearmanTonnage: Number(
      spearman(
        known.map((r) => r.tonnage),
        gains,
      ).toFixed(2),
    ),
    pairs: pairs.length,
    pairsRight: right,
    pairsRightTonnage: rightTonnage,
  };
  console.log(`\n${site}`, report[site]);
  for (const r of [...known].sort((a, b) => b[site].signal - a[site].signal))
    console.log(
      `  ${r[site].signal.toFixed(1).padStart(6)}  ${(r[site].gain ?? 0).toFixed(1).padStart(5)}%  ${String(Math.round(r.tonnage)).padStart(4)}  ${r.trial}: ${r.arm}`,
    );
}
writeFileSync("data/validation.json", JSON.stringify({ ...report, rows }, null, 1) + "\n");
