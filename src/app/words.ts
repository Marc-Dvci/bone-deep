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
/** From this date on, without another strong set, the headline will be about that bone. */
export const nextText = ({ site, on }: { site: Site; on: number }): string =>
  `Next to go quiet: your ${lower(site)}, on ${day(on)}, unless ${YOUR[site][1] ? "they get" : "it gets"} another strong set before.`;
export const inSteps = (n: number): string => `${times(n)} walking`;

export const day = (ms: number, year = false): string =>
  new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "long", ...(year ? { year: "numeric" } : {}) });

export function ago(ms: number, now: number): string {
  // By the calendar: last night was yesterday, even this morning.
  const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(ms).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 14) return `${days} days ago`;
  if (days < 70) return `${Math.floor(days / 7)} weeks ago`;
  return `${Math.round(days / 30.4)} months ago`;
}

/** The headline, for today or for the end of a past month. */
export function sentence(h: Headline, end: number, past = false, most = 0): string {
  if (h.kind === "empty") return "No workouts yet. Your skeleton lights up with the first one.";
  if (h.kind === "all") {
    const who = h.shins ? "Your spine, hips and shins" : "Your spine and hips";
    return `${who} ${past ? "had" : "have"} ${h.shins ? "all" : "both"} had a strong set in ${past ? "those" : "the last"} two weeks.`;
  }
  const [who, many] = YOUR[h.site];
  const have = past ? "hadn't" : many ? "haven't" : "hasn't";
  if (h.kind === "never")
    return most > 0
      ? `${who} ${past ? "had" : many ? "have" : "has"} never got past ${times(most)} the force of walking${past ? " by then" : ""}.`
      : `${past ? "By then, n" : "N"}othing in this log ${past ? "had" : "has"} loaded your ${lower(h.site)}.`;
  return `${who} ${have} had a strong set for ${weeks(end - h.start)}.`;
}

/** Lifts that only exist on a machine, so that their name says enough. */
const MACHINE = /leg press|hack squat|leg (extension|curl)|pulldown|calf (press|extension)|hip (ab|ad)duction/i;
/** The short name of an exercise. What it is done with stays, unless it is a barbell: a machine squat is no squat, and a trap bar no straight one. */
export const plain = (title: string): string =>
  title.replace(/ \(([^)]*)\)$/, (all, what: string) =>
    what === "Barbell" || (what === "Machine" && MACHINE.test(title)) ? "" : all,
  );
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
