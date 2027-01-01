import type { NamedSession, NamedSet } from "./convert";
import { DAY, isStrong, steps } from "./score";
import { SITES, type ScoreModel, type Site } from "./types";

export const WINDOW_DAYS = 28;

export interface Hit {
  start: number;
  set: NamedSet;
  /** Force on the bone, in walking steps. */
  steps: number;
}

export interface SiteReading {
  site: Site;
  /** The set of the last 28 days with the highest force. */
  best?: Hit;
  /** The latest set of at least two steps, however long ago. */
  strong?: Hit;
  /** The set with the highest force of each exercise in the last 28 days, highest first. */
  lifts: Hit[];
}

export interface Reading {
  end: number;
  sites: Record<Site, SiteReading>;
}

const harder = (a: Hit, b: Hit) => b.steps - a.steps;

function hits(model: ScoreModel, session: NamedSession, site: Site, bodyWeightKg: number): Hit[] {
  return session.sets
    .map((set) => ({ start: session.start, set, steps: steps(model, set, site, bodyWeightKg) }))
    .filter((h) => h.steps > 0);
}

export function read(model: ScoreModel, sessions: NamedSession[], bodyWeightKg: number, end: number): Reading {
  const one = (site: Site): SiteReading => {
    const byLift = new Map<string, Hit>();
    let strong: Hit | undefined;
    for (const s of sessions) {
      if (s.start > end) continue;
      const recent = s.start > end - WINDOW_DAYS * DAY;
      if (!recent && strong && s.start <= strong.start) continue;
      for (const h of hits(model, s, site, bodyWeightKg)) {
        if (
          isStrong(h.steps) &&
          (!strong || h.start > strong.start || (h.start === strong.start && h.steps > strong.steps))
        )
          strong = h;
        if (recent && h.steps > (byLift.get(h.set.template)?.steps ?? 0)) byLift.set(h.set.template, h);
      }
    }
    const lifts = [...byLift.values()].sort(harder);
    return { site, lifts, best: lifts[0], strong };
  };
  return { end, sites: { spine: one("spine"), hip: one("hip"), shin: one("shin") } };
}

/** Month ends on the lifter's own calendar, from the first workout to now, newest last, at most `limit` of them. The last one is today. */
export function monthEnds(sessions: NamedSession[], now: number, limit = 24): number[] {
  const first = Math.min(now, ...sessions.map((s) => s.start));
  const ends = [now];
  const d = new Date(now);
  for (let k = 0; ends.length < limit; k++) {
    const end = new Date(d.getFullYear(), d.getMonth() - k, 1).getTime() - 1;
    if (end < first) break;
    ends.unshift(end);
  }
  return ends;
}

export type Headline =
  | { kind: "empty" }
  | { kind: "all"; shins: boolean }
  | { kind: "never"; site: Site }
  | { kind: "since"; site: Site; start: number };

/**
 * The order in which a quiet bone is worth saying first: a broken hip costs the most, then the spine. Lifting hardly ever takes the shins to twice a step, so
 * they come up only for someone who used to get them there.
 */
const FIRST: readonly Site[] = ["hip", "spine", "shin"];
const QUIET_DAYS = 14;

/** The one thing to say first: the first bone, in that order, that has gone two weeks without a strong set. */
export function headline(reading: Reading, sessions: NamedSession[]): Headline {
  if (!sessions.some((s) => s.start <= reading.end)) return { kind: "empty" };
  for (const site of FIRST) {
    const { strong } = reading.sites[site];
    if (!strong) {
      if (site === "shin") continue;
      return { kind: "never", site };
    }
    if (reading.end - strong.start >= QUIET_DAYS * DAY) return { kind: "since", site, start: strong.start };
  }
  const shins = reading.sites.shin.strong;
  return { kind: "all", shins: !!shins && reading.end - shins.start < QUIET_DAYS * DAY };
}

/** Force that leaves a bone fully white on the film, in walking steps. In nine published logs out of ten the spine stays near or below it, so that a heavier month still shows. */
export const WHITE = 8;
/** Brightness on the film: a bone stays grey up to one walking step and is fully white at eight. The curve keeps the hips, at two or three, easy to see. */
export const brightness = (n: number): number => Math.min(1, Math.max(0, (n - 1) / (WHITE - 1))) ** (1 / 3);

export const levels = (reading: Reading): number[] => SITES.map((s) => brightness(reading.sites[s].best?.steps ?? 0));
