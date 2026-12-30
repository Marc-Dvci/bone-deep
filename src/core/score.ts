import type { LoadedSet, ScoreModel, Session, Site } from "./types";

/** Hours in which bone regains its response: the time constant of the osteogenic index. */
export const RECOVERY_HOURS = 6;
const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

/** Peak force on a site during one repetition, in body weights. Zero when the exercise doesn't reach it. */
export function peakLoad(model: ScoreModel, set: LoadedSet, site: Site, bodyWeightKg: number): number {
  const line = model.loads[set.family]?.[site];
  if (!line || bodyWeightKg <= 0) return 0;
  return line.body + (line.external * Math.max(0, set.weightKg)) / bodyWeightKg;
}

/** What a repetition adds to a walking step: 1 means twice the force of a step. */
export function excess(model: ScoreModel, set: LoadedSet, site: Site, bodyWeightKg: number): number {
  return Math.max(0, peakLoad(model, set, site, bodyWeightKg) / model.walking[site] - 1);
}

export interface SetSignal {
  /** Position of the set in the session. */
  index: number;
  excess: number;
  reps: number;
  /** Part of the session's signal that came from this set, before recovery. */
  signal: number;
}

/**
 * The signal of each set that reached a site, heaviest first. Repetitions are pooled over the session, so every set adds
 * `excess × (ln(after + 1) − ln(before + 1))`: with one weight, the sum is exactly `excess × ln(N + 1)`.
 */
export function setSignals(model: ScoreModel, sets: LoadedSet[], site: Site, bodyWeightKg: number): SetSignal[] {
  const reached = sets
    .map((set, index) => ({ index, reps: Math.max(0, set.reps), excess: excess(model, set, site, bodyWeightKg) }))
    .filter((s) => s.excess > 0 && s.reps > 0)
    .sort((a, b) => b.excess - a.excess || a.index - b.index);
  let done = 0;
  return reached.map((s) => {
    const signal = s.excess * (Math.log(done + s.reps + 1) - Math.log(done + 1));
    done += s.reps;
    return { ...s, signal };
  });
}

/** Share of its response that bone has regained after a rest, from 0 to 1. */
export function recovery(hours: number): number {
  return hours <= 0 ? 0 : 1 - Math.exp(-hours / RECOVERY_HOURS);
}

export interface SessionSignal {
  id: string;
  start: number;
  /** Signal sent to the site, recovery included. */
  signal: number;
  recovery: number;
  sets: SetSignal[];
}

/** Signal of every session that reached a site, in time order. */
export function sessionSignals(
  model: ScoreModel,
  sessions: Session[],
  site: Site,
  bodyWeightKg: number,
): SessionSignal[] {
  let last: number | undefined;
  const out: SessionSignal[] = [];
  for (const s of [...sessions].sort((a, b) => a.start - b.start)) {
    const sets = setSignals(model, s.sets, site, bodyWeightKg);
    if (sets.length === 0) continue;
    const r = last === undefined ? 1 : recovery((s.start - last) / HOUR);
    out.push({ id: s.id, start: s.start, recovery: r, sets, signal: r * sets.reduce((t, x) => t + x.signal, 0) });
    last = s.start;
  }
  return out;
}

/** Average weekly signal over the days that end at `end` (the end is included, the beginning is not). */
export function weeklySignal(signals: SessionSignal[], end: number, days = 28): number {
  const from = end - days * DAY;
  const total = signals.reduce((t, s) => (s.start > from && s.start <= end ? t + s.signal : t), 0);
  return (total * 7) / days;
}

/** The same training every week, with its sessions evenly spread. */
export function programmeSignal(
  model: ScoreModel,
  sets: LoadedSet[],
  sessionsPerWeek: number,
  site: Site,
  bodyWeightKg: number,
): number {
  if (sessionsPerWeek <= 0) return 0;
  const once = setSignals(model, sets, site, bodyWeightKg).reduce((t, x) => t + x.signal, 0);
  return sessionsPerWeek * once * recovery((7 * 24) / sessionsPerWeek);
}

/** Weight × repetitions, the number gym apps show. */
export function tonnage(sets: LoadedSet[]): number {
  return sets.reduce((t, s) => t + s.weightKg * s.reps, 0);
}
