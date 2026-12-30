import { useState } from "react";
import { SETS, type Advice } from "../core/advice";
import { copyWithLift, matching, type HevyRoutine } from "../core/routine";
import { addRoutine, HevyError, routines as loadRoutines } from "../hevy/client";
import { NAMES, times, weight, type Unit } from "./words";

interface Props {
  advice: Advice;
  /** The hardest set of the last 28 days for this bone, in steps. */
  now: number;
  unit: Unit;
  connected: boolean;
}

type Step =
  | { at: "idle" | "loading" }
  | { at: "choose"; list: HevyRoutine[]; id: string }
  | { at: "saving"; list: HevyRoutine[]; id: string }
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
      const list = await loadRoutines();
      const id = (matching(list, advice.workout) ?? list[0])?.id;
      setStep(
        id ? { at: "choose", list, id } : { at: "failed", why: "There is no routine in this Hevy account to copy." },
      );
    } catch {
      setStep({ at: "failed", why: "Hevy didn't answer. Try again in a moment." });
    }
  };
  const save = async (list: HevyRoutine[], id: string) => {
    const routine = list.find((r) => r.id === id);
    if (!routine) return;
    setStep({ at: "saving", list, id });
    const body = copyWithLift(routine, lift);
    try {
      await addRoutine(body);
      setStep({ at: "saved", title: body.routine.title });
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
  const chosen = step.at === "choose" || step.at === "saving" ? step.list.find((r) => r.id === step.id) : undefined;

  return (
    <section className="change" aria-labelledby="change-title">
      <h2 id="change-title">
        Add {SETS} sets of {lift.reps} {lift.title.replace(/ \((.*)\)$/, "")}
        {at}
        {each} to {advice.workout || "your next workout"}
      </h2>
      <p>
        Each repetition would load your {NAMES[site].toLowerCase()} with <b>{times(advice.steps)}</b> the force of
        walking. The hardest set of the last 28 days gave {times(now)}.
      </p>
      {step.at === "idle" &&
        (connected ? (
          <button className="main" onClick={() => void start()}>
            Put it in a routine
          </button>
        ) : (
          <a className="main" href="/auth/login">
            Connect Hevy to see yours
          </a>
        ))}
      {step.at === "loading" && <p className="quiet">Reading your routines…</p>}
      {(step.at === "choose" || step.at === "saving") && chosen && (
        <div className="preview">
          <label>
            Copy of
            <select
              value={step.id}
              disabled={step.at === "saving"}
              onChange={(e) => setStep({ ...step, at: "choose", id: e.target.value })}
            >
              {step.list.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </label>
          <ol>
            <li className="new">
              {lift.title}, {SETS} × {lift.reps}
              {at}
            </li>
            {chosen.exercises.map((e, i) => (
              <li key={i}>
                {e.title}, {e.sets.length} {e.sets.length === 1 ? "set" : "sets"}
              </li>
            ))}
          </ol>
          <button className="main" disabled={step.at === "saving"} onClick={() => void save(step.list, step.id)}>
            {step.at === "saving" ? "Saving…" : "Save this copy to Hevy"}
          </button>
          <button className="soft" onClick={() => setStep({ at: "idle" })}>
            Cancel
          </button>
        </div>
      )}
      {step.at === "saved" && (
        <p role="status">
          Saved to Hevy as <b>{step.title}</b>. Your own routine is unchanged.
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
