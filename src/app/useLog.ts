import { useCallback, useEffect, useState } from "react";
import exercises from "../../data/exercises.json";
import { toSession, type HevyWorkout, type NamedSession } from "../core/convert";
import { classify, classifyOwn, type Exercise } from "../core/families";
import { EXAMPLE_BODY_KG, exampleLog } from "../example/log";
import * as hevy from "../hevy/client";
import { forget, keepBody, keepLog, lastUser, readBody, readLog } from "./keep";
import type { Unit } from "./words";

export interface Log {
  mine: boolean;
  signIn: boolean;
  /** Someone used this device before, and the page is finding out whether they are still connected. */
  waiting?: boolean;
  username?: string;
  sessions: NamedSession[];
  unit: Unit;
  bodyKg?: number;
  /** Share of the history read so far, while it is being read. */
  progress?: number;
  failed?: boolean;
  /** Hevy's limit on requests holds up the reading. */
  slow?: boolean;
}

interface Saved {
  version: 3;
  username: string;
  synced: number;
  unit: Unit;
  sessions: NamedSession[];
}
/** Time between two drawings of a history that is still being read. */
const REDRAW = 700;

const known = exercises as Record<string, Exercise>;
const example = (signIn: boolean): Log => ({
  mine: false,
  signIn,
  unit: "kg",
  bodyKg: EXAMPLE_BODY_KG,
  sessions: exampleLog(Date.now()).map((w) => toSession(w, (id, title) => known[id] ?? classify(title))),
});

export function useLog() {
  const [log, setLog] = useState<Log>(() => {
    const username = lastUser();
    return username
      ? { mine: true, signIn: true, waiting: true, username, unit: "kg", sessions: [], bodyKg: readBody() }
      : example(false);
  });

  const load = useCallback(async () => {
    const account = await hevy.account();
    if (!account.connected || !account.username) {
      // The access ended in Hevy, so nothing read through it stays here.
      if (account.signIn && lastUser()) await forget();
      setLog(example(account.signIn));
      return;
    }
    const { username } = account;
    const base = { mine: true, signIn: true, username, bodyKg: readBody() };
    const saved = await readLog<Saved>();
    const usable = saved?.version === 3 && saved.username === username ? saved : undefined;
    const synced = Date.now();
    const byId = new Map((usable?.sessions ?? []).map((s) => [s.id, s]));
    const now = () => [...byId.values()].sort((a, b) => b.start - a.start);
    setLog({ ...base, unit: usable?.unit ?? "kg", sessions: usable?.sessions ?? [], progress: usable ? undefined : 0 });
    try {
      const [own, unit] = await Promise.all([hevy.customExercises(), hevy.weightUnit()]);
      const custom = new Map(own.map((t) => [t.id, classifyOwn(t.title, t.equipment, t.primary_muscle_group)]));
      const convert = (w: HevyWorkout) =>
        toSession(w, (id, title) => known[id] ?? custom.get(id) ?? classifyOwn(title));
      if (usable) {
        const { updated, deleted } = await hevy.changes(usable.synced);
        for (const w of updated) byId.set(w.id, convert(w));
        for (const id of deleted) byId.delete(id);
      } else {
        let drawn = 0;
        await hevy.workouts((list, done, of) => {
          for (const w of list) byId.set(w.id, convert(w));
          const draw = Date.now() - drawn > REDRAW;
          if (draw) {
            // The pause starts once this drawing is on the screen, so that a slow machine isn't asked for the next one before.
            drawn = Infinity;
            requestAnimationFrame(() => setTimeout(() => (drawn = Date.now())));
          }
          setLog((l) => ({ ...l, unit, progress: done / Math.max(1, of), ...(draw ? { sessions: now() } : {}) }));
        });
      }
      const sessions = now();
      await keepLog(username, { version: 3, username, synced, unit, sessions } satisfies Saved);
      setLog((l) => ({ ...l, unit, sessions, progress: undefined }));
    } catch {
      setLog((l) => ({ ...l, sessions: now(), progress: undefined, failed: true }));
    }
  }, []);

  useEffect(() => {
    hevy.whenSlow((slow) => setLog((l) => (!!l.slow === slow ? l : { ...l, slow })));
    void load();
  }, [load]);

  const setBody = (bodyKg: number) => {
    keepBody(bodyKg);
    setLog((l) => ({ ...l, bodyKg }));
  };
  const leave = async () => {
    try {
      await hevy.disconnect();
    } finally {
      await forget();
      setLog(example(true));
    }
  };
  return { log, setBody, leave, retry: () => void load(), showExample: () => setLog(example(true)) };
}
