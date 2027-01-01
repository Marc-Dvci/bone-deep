import type { NamedSet } from "../core/convert";
import type { Headline, Hit } from "../core/reading";
import type { Surprise } from "../core/surprise";
import type { Site } from "../core/types";

export const NAMES: Record<Site, string> = { spine: "Lower spine", hip: "Hips", shin: "Shins" };
/** The site as the subject of a sentence, and whether it takes a plural verb. */
const YOUR: Record<Site, [string, boolean]> = {
  spine: ["Your lower spine", false],
  hip: ["Your hips", true],
  shin: ["Your shins", true],
};

/** A force next to that of a walking step. */
export const times = (n: number): string => `${n.toFixed(1)}×`;
export const inSteps = (n: number): string => `${times(n)} walking`;

export const day = (ms: number, year = false): string =>
  new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "long", ...(year ? { year: "numeric" } : {}) });

export function ago(ms: number, now: number): string {
  const days = Math.floor((now - ms) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 14) return `${days} days ago`;
  if (days < 70) return `${Math.floor(days / 7)} weeks ago`;
  return `${Math.round(days / 30.4)} months ago`;
}

/** The headline, for today or for the end of a past month. */
export function sentence(h: Headline, end: number, past = false): string {
  if (h.kind === "empty") return "No workouts yet. Your skeleton lights up with the first one.";
  if (h.kind === "all") {
    const who = h.shins ? "Your spine, hips and shins" : "Your spine and hips";
    return `${who} ${past ? "had" : "have"} ${h.shins ? "all" : "both"} had a strong set in ${past ? "those" : "the last"} two weeks.`;
  }
  const [who, many] = YOUR[h.site];
  const have = past ? "hadn't" : many ? "haven't" : "hasn't";
  return h.kind === "never"
    ? `${who} ${have} had one strong set ${past ? "by then" : "in this log"}.`
    : `${who} ${have} had a strong set for ${weeks(end - h.start)}.`;
}

const plain = (title: string): string => title.replace(/ \((.*)\)$/, "");
const lower = (site: Site): string => NAMES[site].toLowerCase();

/** What the bar doesn't tell: "Your 80 kg Bent Over Row loads your hips more than your 200 kg Leg Press." */
export function surpriseText({ site, light, heavy }: Surprise, unit: Unit, past = false): string {
  const name = ({ set }: Hit) => `${weight(set.loggedKg, unit)} ${plain(set.title)}`;
  return `Your ${name(light)} ${past ? "loaded" : "loads"} your ${lower(site)} more than your ${name(heavy)}.`;
}
/** The same place on the page for a log without such a pair. */
export const hardestText = ({ set, steps, site }: Hit & { site: Site }, unit: Unit, past = false): string =>
  `Your ${set.loggedKg > 0 ? `${weight(set.loggedKg, unit)} ` : ""}${plain(set.title)} ${past ? "put" : "puts"} ${times(steps)} the force of a step on your ${lower(site)}.`;

const COUNT = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
export function weeks(ms: number): string {
  const n = Math.floor(ms / (7 * 86_400_000));
  if (n >= 10) return `${Math.round(ms / (30.4 * 86_400_000))} months`;
  return `${COUNT[n]} ${n === 1 ? "week" : "weeks"}`;
}

export const KG_PER_LB = 0.45359237;
export type Unit = "kg" | "lbs";
export function weight(kg: number, unit: Unit): string {
  const n = unit === "kg" ? kg : kg / KG_PER_LB;
  return `${Number(n.toFixed(n % 1 > 0.04 && n % 1 < 0.96 ? 1 : 0))} ${unit === "kg" ? "kg" : "lb"}`;
}

/** A set as a lifter would say it. */
export function setText(set: NamedSet, unit: Unit): string {
  if (set.loggedKg > 0) return `${weight(set.loggedKg, unit)} × ${Math.round(set.reps)}`;
  return `${Math.round(set.reps)} ${set.reps > 40 ? "steps on each leg" : "reps"}`;
}

/** A run as its length: 20 minutes, or 3 km. */
export function runText({ seconds, meters }: { seconds?: number; meters?: number }, unit: Unit): string {
  if (seconds) return `${Math.round(seconds / 60)} minutes`;
  const far = (meters ?? 0) / (unit === "kg" ? 1000 : 1609.344);
  return `${Number(far.toFixed(1))} ${unit === "kg" ? "km" : far === 1 ? "mile" : "miles"}`;
}
