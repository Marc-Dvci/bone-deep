import { lastStrong } from "./advice";
import type { NamedSession, NamedSet } from "./convert";
import { DAY, programmeSignal, sessionSignals, weeklySignal, type SessionSignal } from "./score";
import { SITES, type LoadedSet, type ScoreModel, type Site } from "./types";

/** The sites the scoring was tested on, against trials that measured bone density. */
export const TESTED: readonly Site[] = ["spine", "hip"];

export interface Programme {
  bodyWeightKg: number;
  sessionsPerWeek: number;
  sets: LoadedSet[];
}

/** Weekly signal of the trial programme that stands for 100%. */
export function reference(model: ScoreModel, programme: Programme): Record<Site, number> {
  const at = (site: Site) =>
    programmeSignal(model, programme.sets, programme.sessionsPerWeek, site, programme.bodyWeightKg);
  return { spine: at("spine"), hip: at("hip"), shin: at("shin") };
}

export interface SiteReading {
  site: Site;
  /** Weekly signal over 28 days as a share of the trial's: 1 is the same. */
  level: number;
  last?: { start: number; set: NamedSet };
  /** Exercises that sent the signal in those 28 days, with their share, largest first. */
  from: { title: string; share: number }[];
  /** The latest session that reached the site. */
  session?: SessionSignal;
}

export interface Reading {
  end: number;
  sites: Record<Site, SiteReading>;
}

export type SignalsBySite = Record<Site, SessionSignal[]>;

export function allSignals(model: ScoreModel, sessions: NamedSession[], bodyWeightKg: number): SignalsBySite {
  const at = (site: Site) => sessionSignals(model, sessions, site, bodyWeightKg);
  return { spine: at("spine"), hip: at("hip"), shin: at("shin") };
}

export function read(
  model: ScoreModel,
  trial: Record<Site, number>,
  sessions: NamedSession[],
  signals: SignalsBySite,
  bodyWeightKg: number,
  end: number,
): Reading {
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const one = (site: Site): SiteReading => {
    const until = signals[site].filter((s) => s.start <= end);
    const month = until.filter((s) => s.start > end - 28 * DAY);
    const from = new Map<string, number>();
    for (const s of month)
      for (const x of s.sets) {
        const title = byId.get(s.id)?.sets[x.index]?.title ?? "";
        from.set(title, (from.get(title) ?? 0) + x.signal * s.recovery);
      }
    const total = [...from.values()].reduce((a, b) => a + b, 0);
    return {
      site,
      level: trial[site] > 0 ? weeklySignal(month, end) / trial[site] : 0,
      last: lastStrong(model, sessions, site, bodyWeightKg, end),
      from: [...from].map(([title, x]) => ({ title, share: x / total })).sort((a, b) => b.share - a.share),
      session: until.at(-1),
    };
  };
  return { end, sites: { spine: one("spine"), hip: one("hip"), shin: one("shin") } };
}

/** Month ends from the first workout to now, newest last, at most `limit` of them. The last one is today. */
export function monthEnds(sessions: NamedSession[], now: number, limit = 24): number[] {
  const first = Math.min(now, ...sessions.map((s) => s.start));
  const ends = [now];
  const d = new Date(now);
  for (let k = 0; ends.length < limit; k++) {
    const end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - k, 1) - 1;
    if (end < first) break;
    ends.unshift(end);
  }
  return ends;
}

export type Headline =
  | { kind: "empty" }
  | { kind: "both" }
  | { kind: "never"; site: Site }
  | { kind: "since"; site: Site; start: number }
  | { kind: "level"; site: Site; level: number };

/** The one thing to say first. It speaks about the sites that were tested, and about the weaker of the two. */
export function headline(reading: Reading, sessions: NamedSession[]): Headline {
  if (!sessions.some((s) => s.start <= reading.end)) return { kind: "empty" };
  const { spine, hip } = reading.sites;
  const weakest = hip.level <= spine.level ? hip : spine;
  if (weakest.level >= 0.9) return { kind: "both" };
  if (!weakest.last) return { kind: "never", site: weakest.site };
  if (reading.end - weakest.last.start >= 14 * DAY)
    return { kind: "since", site: weakest.site, start: weakest.last.start };
  return { kind: "level", site: weakest.site, level: weakest.level };
}

/** Brightness on the film: the square root keeps a small signal visible, and the trial's dose is full white. */
export const brightness = (level: number): number => Math.sqrt(Math.min(1, Math.max(0, level)));

export const levels = (reading: Reading): number[] => SITES.map((s) => brightness(reading.sites[s].level));
