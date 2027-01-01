import { useMemo, useState, type FormEvent } from "react";
import { oneChange, type Lift } from "../core/advice";
import { model } from "../core/model";
import { headline, months, nextQuiet, read, WHITE } from "../core/reading";
import { hardest, mixed, surprise } from "../core/surprise";
import type { Site } from "../core/types";
import { Bones } from "./Bones";
import { Change } from "./Change";
import { FilmView, useSkeleton } from "./FilmView";
import { Strip } from "./Strip";
import { useLog, type Log } from "./useLog";
import { day, hardestText, KG_PER_LB, nextText, sentence, surpriseText, times, weight } from "./words";

/** For a log without a lift that loads the bone enough: jumps for the hips and shins, a light hinge for the spine. */
const starter = (site: Site, bodyKg: number): Lift => {
  if (site !== "spine")
    return { template: "56092DD1", title: "Box Jump", family: "jump", reps: 5, loggedKg: 0, weightKg: 0 };
  const kg = Math.max(4, Math.round((bodyKg * 0.15) / 2) * 2);
  return {
    template: "72CFFAD5",
    title: "Romanian Deadlift (Dumbbell)",
    family: "good_morning",
    reps: 8,
    loggedKg: kg,
    weightKg: 2 * kg,
  };
};

const NOTICES: Record<string, string> = {
  declined: "Hevy wasn't connected, because access was declined. You can connect at any time.",
  failed: "Hevy didn't confirm the sign-in. Please try once more.",
  off: "This copy of Bone Deep has no Hevy sign-in. The example log works in full.",
};
/** What happened on the way back from Hevy, read once and cleared from the address. */
function signInNotice(): string | undefined {
  const why = new URLSearchParams(location.search).get("sign-in");
  if (why) history.replaceState(null, "", location.pathname);
  return why ? NOTICES[why] : undefined;
}

export function App() {
  const { log, setBody, leave, retry, showExample } = useLog();
  const [notice] = useState(signInNotice);
  const skeleton = useSkeleton();
  const [site, setSite] = useState<Site>();
  const [past, setPast] = useState<number>();
  const [weighs, setWeighs] = useState(false);
  const [now] = useState(() => Date.now());

  const bodyKg = log.bodyKg ?? 0;
  const { sessions } = log;
  const readings = useMemo(
    () => months(sessions, now).map(({ from, end }) => read(model, sessions, bodyKg, end, from)),
    [sessions, bodyKg, now],
  );
  const today = useMemo(() => read(model, sessions, bodyKg, now), [sessions, bodyKg, now]);
  const chosen = Math.min(past ?? readings.length - 1, readings.length - 1);
  const isToday = chosen === readings.length - 1;
  const reading = isToday ? today : readings[chosen];
  const says = reading && headline(reading, sessions);
  const quiet = says && "site" in says ? says.site : undefined;
  const pair = reading && surprise(reading);
  const top = reading && hardest(reading);
  const shins = reading?.sites.shin.best?.steps ?? 0;
  const advice = useMemo(
    () => (isToday && quiet ? oneChange(model, sessions, quiet, bodyKg, now, starter(quiet, bodyKg)) : undefined),
    [isToday, quiet, sessions, bodyKg, now],
  );
  if (!reading || !says) return null;
  const reads = log.progress !== undefined;
  const most = quiet ? reading.sites[quiet].most : 0;
  const next = isToday && says.kind === "all" ? nextQuiet(reading) : undefined;
  const levers = pair && mixed(pair) && (
    <>
      {" "}
      The first force is <a href="/method.html#levers">calculated from levers</a>, which tend to come out low. The
      second was measured.
    </>
  );
  const blank = log.mine && (log.waiting || !log.bodyKg || says.kind === "empty");

  return (
    <>
      <header>
        <a className="name" href="/">
          Bone Deep
        </a>
        <Account log={log} onLeave={() => void leave()} onWeigh={() => setWeighs(true)} />
      </header>
      <main>
        <div className="left">
          <FilmView
            skeleton={skeleton}
            reading={reading}
            chosen={site}
            onChoose={setSite}
            label={
              isToday
                ? `28 days to ${day(reading.end)}`
                : new Date(reading.end).toLocaleDateString("en-GB", { month: "long", year: "numeric" })
            }
            blank={blank}
            quiet={quiet}
          />
          <div className="wedge" aria-hidden="true">
            <i />
            <span>1× walking</span>
            <span>Brighter means more force</span>
            <span>{WHITE}× or more</span>
          </div>
        </div>
        <div className="right">
          {log.waiting ? (
            <p className="quiet">Opening your log…</p>
          ) : log.mine && (weighs || !log.bodyKg) ? (
            <BodyWeight
              log={log}
              onSet={(kg) => {
                setBody(kg);
                setWeighs(false);
              }}
              onCancel={log.bodyKg ? () => setWeighs(false) : undefined}
            />
          ) : (
            <>
              {!log.mine && (
                <p className="quiet example">
                  Bone Deep shows which of your Hevy lifts load your bones. This is an example lifter.
                </p>
              )}
              <h1 aria-live="polite">
                {reads
                  ? `Reading your history, ${Math.round((log.progress ?? 0) * 100)}%`
                  : says.kind === "all" && (pair || top)
                    ? pair
                      ? surpriseText(pair, log.unit, !isToday)
                      : top && hardestText(top, log.unit, !isToday)
                    : sentence(says, reading.end, !isToday, most)}
              </h1>
              {says.kind === "all" && !reads && (pair || top) && (
                <p>
                  {pair &&
                    `${times(pair.light.steps)} the force of walking, against ${times(pair.heavy.steps)}: what the bar weighs says little about what reaches the bone. `}
                  {sentence(says, reading.end, !isToday)}
                  {!says.shins &&
                    shins > 0 &&
                    ` Your shins got ${times(shins)} at most. Lifting seldom takes them to 2×, while a run or a jump does.`}
                  {levers}
                </p>
              )}
              {next && !reads && (pair || top) && <p className="also">{nextText(next)}</p>}
              {notice && !log.mine && <p role="alert">{notice}</p>}
              {log.slow && (
                <p role="status">
                  Hevy lets a site read only so much at a time. The rest of your history follows by itself, within about
                  five minutes.
                </p>
              )}
              {blank && !reads && (
                <>
                  <p>Log a workout in Hevy and come back, or see what a year of training looks like.</p>
                  <button className="main start" onClick={showExample}>
                    Open the example log
                  </button>
                </>
              )}
              {log.failed && (
                <p role="alert">
                  Hevy stopped answering before the end of your history.{" "}
                  <button className="link" onClick={retry}>
                    Try again
                  </button>
                </p>
              )}
              {advice && !reads && (
                <Change
                  key={`${advice.lift.template}${advice.workout}`}
                  advice={advice}
                  now={reading.sites[advice.site].best?.steps ?? 0}
                  unit={log.unit}
                  connected={log.mine}
                />
              )}
              {says.kind !== "all" && !blank && !reads && pair && (
                <p className="also">
                  {surpriseText(pair, log.unit, !isToday)}
                  {levers}
                </p>
              )}
              {!blank && (
                <>
                  <Bones reading={reading} quiet={quiet} past={!isToday} unit={log.unit} open={site} onOpen={setSite} />
                  <Strip skeleton={skeleton} readings={readings} chosen={chosen} onChoose={setPast} reads={reads} />
                  <p className="about">
                    1× is the force of one walking step on this bone, at {weight(bodyKg, log.unit)} of body weight. Bone
                    answers to loads beyond what it meets every day. I found no study that says how far beyond, so 2× is
                    my own line for a strong set. The film scores the three places where studies have measured the force
                    of lifts, so a bench press or a curl leaves it dark. It shows the estimated force of your sets, and
                    only a scan shows bone density.
                  </p>
                </>
              )}
            </>
          )}
        </div>
      </main>
      <footer>
        <a href="/method.html">How it is scored</a>
        <a href="/privacy.html">Privacy</a>
        <a href="https://github.com/Marc-Dvci/bone-deep">Source code</a>
        <span>
          An independent companion for Hevy. Skeleton: BodyParts3D, © The Database Center for Life Science, CC BY 4.0
        </span>
      </footer>
    </>
  );
}

function Account({ log, onLeave, onWeigh }: { log: Log; onLeave: () => void; onWeigh: () => void }) {
  if (log.mine)
    return (
      <div className="account">
        <span>
          {log.username}
          {log.bodyKg && (
            <>
              ,{" "}
              <button className="link" onClick={onWeigh} aria-label="Change your body weight">
                {weight(log.bodyKg, log.unit)}
              </button>
            </>
          )}
        </span>
        <button className="soft" onClick={onLeave}>
          Disconnect
        </button>
      </div>
    );
  return (
    <div className="account">
      <span>Example log</span>
      {log.signIn && (
        <a className="main" href="/auth/login">
          Connect Hevy
        </a>
      )}
    </div>
  );
}

function BodyWeight({ log, onSet, onCancel }: { log: Log; onSet: (kg: number) => void; onCancel?: () => void }) {
  const factor = log.unit === "kg" ? 1 : KG_PER_LB;
  const [text, setText] = useState(() => (log.bodyKg ? String(Math.round((log.bodyKg / factor) * 10) / 10) : ""));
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
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label={`Body weight in ${log.unit === "kg" ? "kilograms" : "pounds"}`}
        />
        {log.unit === "kg" ? "kg" : "lb"}
      </label>
      <button className="main" disabled={!good}>
        Show my X-ray
      </button>
      {onCancel && (
        <button type="button" className="soft" onClick={onCancel}>
          Cancel
        </button>
      )}
      {log.progress !== undefined && <p className="quiet">Reading your history, {Math.round(log.progress * 100)}%</p>}
    </form>
  );
}
