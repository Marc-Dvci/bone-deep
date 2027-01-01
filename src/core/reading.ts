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
  /** The set of the last 28 days, or of the month, with the highest force. */
  best?: Hit;
  /** The latest set of at least two steps, however long ago. */
  strong?: Hit;
  /** The highest force of the whole log until then, in walking steps. */
  most: number;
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

/** What the sets after `from` and until `end` did to each bone. */
export function read(
  model: ScoreModel,
  sessions: NamedSession[],
  bodyWeightKg: number,
  end: number,
  from = end - WINDOW_DAYS * DAY,
): Reading {
  const one = (site: Site): SiteReading => {
    const byLift = new Map<string, Hit>();
    let strong: Hit | undefined;
    let most = 0;
    for (const s of sessions) {
      if (s.start > end) continue;
      const recent = s.start > from;
      for (const h of hits(model, s, site, bodyWeightKg)) {
        most = Math.max(most, h.steps);
        if (
          isStrong(h.steps) &&
          (!strong || h.start > strong.start || (h.start === strong.start && h.steps > strong.steps))
        )
          strong = h;
        if (recent && h.steps > (byLift.get(h.set.template)?.steps ?? 0)) byLift.set(h.set.template, h);
      }
    }
    const lifts = [...byLift.values()].sort(harder);
    return { site, lifts, best: lifts[0], strong, most };
  };
  return { end, sites: { spine: one("spine"), hip: one("hip"), shin: one("shin") } };
}

/** A stretch of days: after `from`, until `end`. */
export interface Span {
  from: number;
  end: number;
}
/**
 * The whole months of the lifter's own calendar, from the first workout on, newest last, at most `limit` of them. The last one is now: 28 days, or
 * all of this month once it is longer, so that every workout is in one.
 */
export function months(sessions: NamedSession[], now: number, limit = 24): Span[] {
  const first = sessions.reduce((least, s) => Math.min(least, s.start), now);
  const d = new Date(now);
  const before = (k: number) => new Date(d.getFullYear(), d.getMonth() - k, 1).getTime() - 1;
  const spans: Span[] = [{ from: Math.min(now - WINDOW_DAYS * DAY, before(0)), end: now }];
  for (let k = 0; spans.length < limit && before(k) >= first; k++)
    spans.unshift({ from: before(k + 1), end: before(k) });
  return spans;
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

/** The bone that goes quiet next, among those that had a strong set, and when, unless it gets another one. */
export function nextQuiet({ sites }: Reading): { site: Site; on: number } | undefined {
  return FIRST.flatMap((site) => {
    const { strong } = sites[site];
    return strong ? [{ site, on: strong.start + QUIET_DAYS * DAY }] : [];
  }).sort((a, b) => a.on - b.on)[0];
}

/** Force that leaves a bone fully white on the film, in walking steps. Five published logs out of six stay below it at the spine, so that a heavier month still shows. */
export const WHITE = 12;
/** Brightness on the film: a bone stays grey up to one walking step and is fully white at twelve. The curve keeps the hips, at two or three, easy to see. */
export const brightness = (n: number): number => Math.min(1, Math.max(0, (n - 1) / (WHITE - 1))) ** 0.3;

export const levels = (reading: Reading): number[] => SITES.map((s) => brightness(reading.sites[s].best?.steps ?? 0));
/** The same for the small films of the months, where a strong set has to be told from a weaker one at a glance. */
export const contrast = (reading: Reading): number[] =>
  SITES.map((s) => {
    const n = reading.sites[s].best?.steps ?? 0;
    return isStrong(n) ? Math.max(0.8, brightness(n)) : 0.6 * brightness(n);
  });
