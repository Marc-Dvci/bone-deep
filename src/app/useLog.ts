import { useCallback, useEffect, useState } from "react";
import exercises from "../../data/exercises.json";
import { toSession, type HevyWorkout, type NamedSession } from "../core/convert";
import { classify, type Exercise } from "../core/families";
import { EXAMPLE_BODY_KG, exampleLog } from "../example/log";
import * as hevy from "../hevy/client";
import type { Unit } from "./words";

export interface Log {
  mine: boolean;
  signIn: boolean;
  username?: string;
  sessions: NamedSession[];
  unit: Unit;
  bodyKg?: number;
  /** Share of the history read so far, while it is being read. */
  progress?: number;
  failed?: boolean;
}

interface Saved {
  version: 2;
  username: string;
  synced: number;
  unit: Unit;
  sessions: NamedSession[];
}
const LOG = "bone-deep.log";
const BODY = "bone-deep.body";

const read = <T>(key: string): T | undefined => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? undefined;
  } catch {
    return undefined;
  }
};
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Without room on the device, the history is read again next time.
  }
};

const known = exercises as Record<string, Exercise>;
const example = (signIn: boolean): Log => ({
  mine: false,
  signIn,
  unit: "kg",
  bodyKg: EXAMPLE_BODY_KG,
  sessions: exampleLog(Date.now()).map((w) => toSession(w, (id, title) => known[id] ?? classify(title))),
});

export function useLog() {
  const [log, setLog] = useState<Log>(() => example(false));

  const load = useCallback(async () => {
    const account = await hevy.account();
    if (!account.connected || !account.username) {
      setLog(example(account.signIn));
      return;
    }
    const { username } = account;
    const base = { mine: true, signIn: true, username, bodyKg: read<number>(BODY) };
    const saved = read<Saved>(LOG);
    const usable = saved?.version === 2 && saved.username === username ? saved : undefined;
    const synced = Date.now();
    setLog({ ...base, unit: usable?.unit ?? "kg", sessions: usable?.sessions ?? [], progress: usable ? undefined : 0 });
    try {
      const custom = new Map((await hevy.customExercises()).map((t) => [t.id, classify(t.title, t.equipment)]));
      const convert = (w: HevyWorkout) => toSession(w, (id, title) => known[id] ?? custom.get(id) ?? classify(title));
      const unit = await hevy.weightUnit();
      const byId = new Map((usable?.sessions ?? []).map((s) => [s.id, s]));
      const now = () => [...byId.values()].sort((a, b) => b.start - a.start);
      if (usable) {
        const { updated, deleted } = await hevy.changes(usable.synced);
        for (const w of updated) byId.set(w.id, convert(w));
        for (const id of deleted) byId.delete(id);
      } else {
        await hevy.workouts((list, done, of) => {
          for (const w of list) byId.set(w.id, convert(w));
          setLog((l) => ({ ...l, unit, sessions: now(), progress: done / Math.max(1, of) }));
        });
      }
      const sessions = now();
      write(LOG, { version: 2, username, synced, unit, sessions } satisfies Saved);
      setLog((l) => ({ ...l, unit, sessions, progress: undefined }));
    } catch {
      setLog((l) => ({ ...l, progress: undefined, failed: true }));
    }
  }, []);

  useEffect(() => void load(), [load]);

  const setBody = (bodyKg: number) => {
    write(BODY, bodyKg);
    setLog((l) => ({ ...l, bodyKg }));
  };
  const leave = async () => {
    await hevy.disconnect();
    localStorage.removeItem(LOG);
    localStorage.removeItem(BODY);
    setLog(example(true));
  };
  return { log, setBody, leave, retry: () => void load(), showExample: () => setLog(example(true)) };
}
