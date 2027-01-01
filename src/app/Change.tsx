import { useState } from "react";
import { AGAIN, SETS, type Advice } from "../core/advice";
import { fromWorkout, matching, toBody, withLift, type HevyRoutine } from "../core/routine";
import { addRoutine, HevyError, latest, routines as loadRoutines } from "../hevy/client";
import { day, NAMES, plain, runText, times, weight, type Unit } from "./words";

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

/** Stands for a routine that holds nothing yet. */
const OWN = "own";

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
  const short = each ? lift.title.replace(/ \(Dumbbell\)$/, "") : plain(lift.title);
  const name = short + (lift.family === "jump" ? "s" : "");
  const run = lift.seconds || lift.meters;
  const sets = run ? runText(lift, unit) : `${SETS} × ${lift.reps}${at}`;

  /** When no workout suits it, or the one that does is too old to copy, it starts a routine of its own. */
  const alone = (list: Base[]) => {
    const title = run ? "Run" : lift.family === "jump" ? "Jumps" : name;
    const own = { routine: { id: OWN, title, exercises: [] }, label: "nothing: a routine of its own" };
    setStep({ at: "choose", list: [own, ...list], id: OWN });
  };
  const start = async () => {
    setStep({ at: "loading" });
    try {
      const routines = await loadRoutines();
      const list: Base[] = routines.map((routine) => ({ routine, label: routine.title }));
      if (!advice.workout) return alone(list);
      const same = matching(routines, advice.workout);
      if (same) return setStep({ at: "choose", list, id: same.id });
      const done = await latest();
      // Many workouts can have the name that Hevy gave them, so the one that was meant comes first.
      const workout = done.find((w) => w.id === advice.session) ?? matching(done, advice.workout);
      if (!workout) return alone(list);
      const routine = fromWorkout(workout);
      const label = `${routine.title}, your workout of ${day(Date.parse(workout.start_time))}`;
      setStep({ at: "choose", list: [{ routine, label }, ...list], id: routine.id });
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
      const full = e instanceof HevyError && e.code === "routine-limit-exceeded";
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
        {advice.goal && advice.from === "build"
          ? `Keep adding weight to your ${name}, for sets of ${lift.reps}`
          : advice.goal
            ? `Work up to ${weight(advice.goal, unit)}${each} on ${name}, for sets of ${lift.reps}`
            : `Add ${run ? `${runText(lift, unit)} of ${name}` : `${SETS} sets of ${lift.reps} ${name}${at}${each}`} ${advice.workout ? `to your “${advice.workout}” workout` : "on a day of its own"}`}
      </h2>
      <p>
        {reason(advice, unit)}{" "}
        {run ? "Each step" : advice.goal ? `At ${weight(advice.goal, unit)}, each repetition` : "Each repetition"} would
        load your {NAMES[site].toLowerCase()} with <b>{times(advice.steps)}</b> the force of walking. A set counts as
        strong from 2×, and{" "}
        {now > 0 ? `your highest in the last 28 days is ${times(now)}.` : "nothing in your last 28 days reached them."}
      </p>
      {step.at === "idle" &&
        (connected ? (
          <button className="main" onClick={() => void start()}>
            Put it in a new routine
          </button>
        ) : (
          <>
            <a className="main" href="/auth/login">
              Connect Hevy to see yours
            </a>
            <p className="asks">
              Bone Deep reads your workouts, and adds a routine only when you press Save. Your log stays in this
              browser.
            </p>
          </>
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
                  {lift.title}, {sets}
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
          Saved to your Hevy routines as <b>{step.title}</b>. Everything you had is unchanged.{" "}
          <a href="https://hevy.com/routines" target="_blank" rel="noreferrer">
            See it in Hevy
          </a>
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

/** Why this exercise, when it isn't one they do already. */
function reason({ from, last, lift, site }: Advice, unit: Unit): string {
  const bone = NAMES[site].toLowerCase();
  if (from === "old" && last) {
    const less = lift.loggedKg > 0 ? `, so this starts again at ${AGAIN * 100}% of what you lifted` : "";
    return `You last did it on ${day(last)}${less}.`;
  }
  if (from === "build")
    return `Your log supports ${weight(lift.loggedKg, unit)} today, so the routine starts there, and the rest is a plan for months.`;
  if (from === "more") return `Your log supports ${weight(lift.loggedKg, unit)} today, so the routine starts there.`;
  if (from === "new")
    return `No lift in your log loads your ${bone} enough${lift.family === "jump" ? ", and a jump does it without any weight" : ""}.`;
  return "";
}
