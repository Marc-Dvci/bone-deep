import type { Headline } from "../core/reading";
import type { Site } from "../core/types";

export const NAMES: Record<Site, string> = { spine: "Lower spine", hip: "Hips", shin: "Shins" };
/** The site as the subject of a sentence, and whether it takes a plural verb. */
const YOUR: Record<Site, [string, boolean]> = {
  spine: ["Your lower spine", false],
  hip: ["Your hips", true],
  shin: ["Your shins", true],
};

export const percent = (level: number): string =>
  level > 0 && level < 0.01 ? "under 1%" : `${Math.round(level * 100)}%`;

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

export function sentence(h: Headline, end: number): string {
  if (h.kind === "empty") return "No workouts yet. Your skeleton lights up with the first one.";
  if (h.kind === "both") return "Your spine and your hips both get what built bone in the trial.";
  const [who, many] = YOUR[h.site];
  if (h.kind === "never") return `${who} ${many ? "haven't" : "hasn't"} had one strong set in this log.`;
  if (h.kind === "since") return `${who} ${many ? "haven't" : "hasn't"} had a strong set for ${weeks(end - h.start)}.`;
  return `${who} ${many ? "get" : "gets"} ${percent(h.level)} of what built bone in the trial.`;
}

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
