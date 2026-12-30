import { useMemo, useState, type FormEvent } from "react";
import { oneChange, type Lift } from "../core/advice";
import { model, trial as programme } from "../core/model";
import { allSignals, headline, monthEnds, read, reference } from "../core/reading";
import type { Site } from "../core/types";
import { Bones } from "./Bones";
import { Change } from "./Change";
import { FilmView, useSkeleton } from "./FilmView";
import { Strip } from "./Strip";
import { useLog, type Log } from "./useLog";
import { day, KG_PER_LB, sentence, weight } from "./words";

const trial = reference(model, programme);
/** For a log without a lift that reaches the bone: one that needs a single dumbbell and no rack. */
const starters = (bodyKg: number): Lift[] => {
  const kg = Math.max(4, Math.round((bodyKg * 0.2) / 2) * 2);
  return [{ template: "3D0C7C75", title: "Goblet Squat", family: "front_squat", loggedKg: kg, weightKg: kg }];
};

export function App() {
  const { log, setBody, leave, retry } = useLog();
  const skeleton = useSkeleton();
  const [site, setSite] = useState<Site>();
  const [past, setPast] = useState<number>();
  const [now] = useState(() => Date.now());

  const bodyKg = log.bodyKg ?? 0;
  const { sessions } = log;
  const signals = useMemo(() => allSignals(model, sessions, bodyKg), [sessions, bodyKg]);
  const readings = useMemo(
    () => monthEnds(sessions, now).map((end) => read(model, trial, sessions, signals, bodyKg, end)),
    [sessions, signals, bodyKg, now],
  );
  const chosen = Math.min(past ?? readings.length - 1, readings.length - 1);
  const reading = readings[chosen];
  const says = reading && headline(reading, sessions);
  const target: Site = reading && reading.sites.spine.level < reading.sites.hip.level ? "spine" : "hip";
  const isToday = chosen === readings.length - 1;
  const advice = useMemo(
    () =>
      isToday && says && says.kind !== "both"
        ? oneChange(model, sessions, target, bodyKg, now, starters(bodyKg))
        : undefined,
    [isToday, says, sessions, target, bodyKg, now],
  );
  if (!reading || !says) return null;

  return (
    <>
      <header>
        <a className="name" href="/">
          Bone Deep
        </a>
        <Account log={log} onLeave={() => void leave()} />
      </header>
      <main>
        <div className="left">
          <FilmView
            skeleton={skeleton}
            reading={reading}
            chosen={site}
            onChoose={setSite}
            label={isToday ? `28 days to ${day(reading.end)}` : `28 days to ${day(reading.end, true)}`}
          />
          <div className="wedge" aria-hidden="true">
            <i />
            <span>0</span>
            <span>Signal, compared with the trial that built bone</span>
            <span>100%</span>
          </div>
        </div>
        <div className="right">
          {log.mine && !log.bodyKg ? (
            <BodyWeight log={log} onSet={setBody} />
          ) : (
            <>
              <h1>{sentence(says, reading.end)}</h1>
              {log.progress !== undefined && (
                <p className="quiet" role="status">
                  Reading your history, {Math.round(log.progress * 100)}%
                </p>
              )}
              {log.failed && (
                <p role="alert">
                  Hevy stopped answering before the end of your history.{" "}
                  <button className="link" onClick={retry}>
                    Try again
                  </button>
                </p>
              )}
              {advice && log.progress === undefined && (
                <Change
                  key={`${advice.lift.template}${advice.workout}`}
                  advice={advice}
                  trialSignal={trial[target]}
                  unit={log.unit}
                  connected={log.mine}
                />
              )}
              <Bones reading={reading} sessions={sessions} unit={log.unit} open={site} onOpen={setSite} />
              <Strip skeleton={skeleton} readings={readings} chosen={chosen} onChoose={setPast} />
              <p className="trial">
                100% is the weekly signal of a <a href="https://pubmed.ncbi.nlm.nih.gov/28975661/">trial</a> in which
                two half-hours of heavy lifting a week raised bone density in the spine by about 3% in eight months. The
                film shows signal sent to bone, which only a scan can turn into density.
              </p>
            </>
          )}
        </div>
      </main>
      <footer>
        <a href="/method.html">How it is scored</a>
        <a href="/privacy.html">Privacy</a>
        <span>
          An independent companion for Hevy. Skeleton: BodyParts3D, © The Database Center for Life Science, CC BY 4.0
        </span>
      </footer>
    </>
  );
}

function Account({ log, onLeave }: { log: Log; onLeave: () => void }) {
  if (log.mine)
    return (
      <div className="account">
        <span>
          {log.username}
          {log.bodyKg ? `, ${weight(log.bodyKg, log.unit)}` : ""}
        </span>
        <button className="soft" onClick={onLeave}>
          Disconnect
        </button>
      </div>
    );
  return (
    <div className="account">
      <span>This is an example log.</span>
      {log.signIn && (
        <a className="main" href="/auth/login">
          Connect Hevy
        </a>
      )}
    </div>
  );
}

function BodyWeight({ log, onSet }: { log: Log; onSet: (kg: number) => void }) {
  const [text, setText] = useState("");
  const factor = log.unit === "kg" ? 1 : KG_PER_LB;
  const kg = Number(text.replace(",", ".")) * factor;
  const good = kg >= 30 && kg <= 250;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (good) onSet(kg);
  };
  return (
    <form className="body" onSubmit={submit}>
      <h1>What do you weigh?</h1>
      <p>Bones carry you as well as the bar. The number stays on this device.</p>
      <label>
        <input
          inputMode="decimal"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label={`Body weight in ${log.unit === "kg" ? "kilograms" : "pounds"}`}
        />
        {log.unit === "kg" ? "kg" : "lb"}
      </label>
      <button className="main" disabled={!good}>
        Show my X-ray
      </button>
      {log.progress !== undefined && <p className="quiet">Reading your history, {Math.round(log.progress * 100)}%</p>}
    </form>
  );
}
