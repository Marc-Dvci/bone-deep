import { useState } from "react";
import { SETS, type Advice } from "../core/advice";
import { fromWorkout, matching, toBody, withLift, type HevyRoutine } from "../core/routine";
import { addRoutine, HevyError, latest, routines as loadRoutines } from "../hevy/client";
import { day, NAMES, times, weight, type Unit } from "./words";

interface Props {
  advice: Advice;
  /** The highest force of the last 28 days on this bone, in steps. */
  now: number;
  unit: Unit;
  connected: boolean;
}

/** What the copy starts from: a routine, or a workout already done. */
interface Base {
  routine: HevyRoutine;
  label: string;
}

type Step =
  | { at: "idle" | "loading" }
  | { at: "choose" | "saving"; list: Base[]; id: string }
  | { at: "saved"; title: string }
  | { at: "failed"; why: string };

export function Change({ advice, now, unit, connected }: Props) {
  const [step, setStep] = useState<Step>({ at: "idle" });
  const { lift, site } = advice;
  const at = lift.loggedKg > 0 ? ` at ${weight(lift.loggedKg, unit)}` : "";
  const each = lift.weightKg > lift.loggedKg * 1.5 ? " in each hand" : "";

  const start = async () => {
    setStep({ at: "loading" });
    try {
      const routines = await loadRoutines();
      const list: Base[] = routines.map((routine) => ({ routine, label: routine.title }));
      const same = matching(routines, advice.workout);
      let id = same?.id;
      if (!same) {
        const done = await latest();
        const workout = matching(done, advice.workout) ?? done[0];
        if (workout) {
          const routine = fromWorkout(workout);
          list.unshift({ routine, label: `${routine.title}, your workout of ${day(Date.parse(workout.start_time))}` });
          id = routine.id;
        }
      }
      setStep(id ? { at: "choose", list, id } : { at: "failed", why: "There is nothing in this account to copy yet." });
    } catch {
      setStep({ at: "failed", why: "Hevy didn't answer. Try again in a moment." });
    }
  };
  const save = async (list: Base[], id: string, copy: HevyRoutine) => {
    setStep({ at: "saving", list, id });
    try {
      await addRoutine(toBody(copy));
      setStep({ at: "saved", title: copy.title });
    } catch (e) {
      const full = e instanceof HevyError && e.status === 403;
      setStep({
        at: "failed",
        why: full
          ? "Hevy's free plan holds four routines, and yours are taken."
          : "Hevy didn't save it. Your routines are as they were.",
      });
    }
  };
  const base =
    step.at === "choose" || step.at === "saving" ? step.list.find((b) => b.routine.id === step.id) : undefined;
  const copy = base && withLift(base.routine, lift);
  const known = base?.routine.exercises.some((e) => e.exercise_template_id === lift.template);

  return (
    <section className="change" aria-labelledby="change-title">
      <h2 id="change-title">
        Add {SETS} sets of {lift.reps} {lift.title.replace(/ \((.*)\)$/, "")}
        {at}
        {each} to {advice.workout || "your next workout"}
      </h2>
      <p>
        Each repetition would load your {NAMES[site].toLowerCase()} with <b>{times(advice.steps)}</b> the force of
        walking. A set counts as strong from 2×, and your highest in the last 28 days is {times(now)}.
      </p>
      {step.at === "idle" &&
        (connected ? (
          <button className="main" onClick={() => void start()}>
            Put it in a routine
          </button>
        ) : (
          <a className="soft" href="/auth/login">
            Connect Hevy to see yours
          </a>
        ))}
      {step.at === "loading" && <p className="quiet">Reading your routines…</p>}
      {(step.at === "choose" || step.at === "saving") && copy && (
        <div className="preview">
          <label>
            Copy of
            <select
              value={step.id}
              disabled={step.at === "saving"}
              onChange={(e) => setStep({ ...step, at: "choose", id: e.target.value })}
            >
              {step.list.map(({ routine, label }) => (
                <option key={routine.id} value={routine.id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <ol>
            {copy.exercises.map((e, i) =>
              i === 0 ? (
                <li key={i} className={known ? "new known" : "new"}>
                  {lift.title}, {SETS} × {lift.reps}
                  {at}
                </li>
              ) : (
                <li key={i}>
                  {e.title}, {e.sets.length} {e.sets.length === 1 ? "set" : "sets"}
                </li>
              ),
            )}
          </ol>
          <button className="main" disabled={step.at === "saving"} onClick={() => void save(step.list, step.id, copy)}>
            {step.at === "saving" ? "Saving…" : "Save this copy to Hevy"}
          </button>
          <button className="soft" onClick={() => setStep({ at: "idle" })}>
            Cancel
          </button>
        </div>
      )}
      {step.at === "saved" && (
        <p role="status">
          Saved to your Hevy routines as <b>{step.title}</b>. Everything you had is unchanged.
        </p>
      )}
      {step.at === "failed" && (
        <p role="alert">
          {step.why}{" "}
          <button className="link" onClick={() => setStep({ at: "idle" })}>
            Back
          </button>
        </p>
      )}
    </section>
  );
}
