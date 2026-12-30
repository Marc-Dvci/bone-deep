import { sourceOf } from "../core/model";
import type { NamedSession } from "../core/convert";
import type { Reading, SiteReading } from "../core/reading";
import { SITES, type Site } from "../core/types";
import { ago, day, NAMES, percent, weight, type Unit } from "./words";

interface Props {
  reading: Reading;
  sessions: NamedSession[];
  unit: Unit;
  open?: Site;
  onOpen: (site: Site | undefined) => void;
}

export function Bones({ reading, sessions, unit, open, onOpen }: Props) {
  return (
    <div className="bones" role="table" aria-label="Signal at each bone">
      <div className="bones-head" role="row">
        <span role="columnheader">Bone</span>
        <span role="columnheader">Last 28 days</span>
        <span role="columnheader">Last strong set</span>
      </div>
      {SITES.map((site) => {
        const r = reading.sites[site];
        const isOpen = open === site;
        return (
          <div key={site} className="bone" role="rowgroup">
            <button
              className="bone-row"
              role="row"
              aria-expanded={isOpen}
              onClick={() => onOpen(isOpen ? undefined : site)}
            >
              <span role="cell">{NAMES[site]}</span>
              <span role="cell" className="level">
                <i style={{ ["--level" as string]: Math.min(1, r.level) }} />
                {percent(r.level)}
              </span>
              <span role="cell">{r.last ? `${r.last.set.title}, ${ago(r.last.start, reading.end)}` : "None yet"}</span>
              <svg viewBox="0 0 12 12" aria-hidden="true">
                <path d="M2.5 4.5 6 8l3.5-3.5" />
              </svg>
            </button>
            {isOpen && <Detail r={r} sessions={sessions} unit={unit} />}
          </div>
        );
      })}
    </div>
  );
}

function Detail({ r, sessions, unit }: { r: SiteReading; sessions: NamedSession[]; unit: Unit }) {
  const session = r.session && sessions.find((s) => s.id === r.session?.id);
  if (!r.session || !session)
    return <p className="detail">Nothing in this log has reached this bone with more force than a walk.</p>;
  const total = r.session.sets.reduce((t, s) => t + s.signal, 0);
  const strongest = session.sets[r.session.sets[0]?.index ?? 0];
  const source = strongest && sourceOf(strongest.family, r.site);
  const half = halfWay(r.session.sets.map((s) => s.signal));
  return (
    <div className="detail">
      <p>
        On {day(r.session.start)}, {half.sets === 1 ? "the heaviest set" : `the ${half.sets} heaviest sets`} gave{" "}
        {percent(half.share)} of what this bone heard
        {r.session.sets.length > half.sets ? `. The other ${r.session.sets.length - half.sets} gave the rest.` : "."}
      </p>
      <ol className="sets" aria-label="Signal of each set, heaviest first">
        {r.session.sets.map((s) => {
          const set = session.sets[s.index];
          if (!set) return null;
          return (
            <li key={s.index}>
              <i
                style={{ height: `${Math.max(2, (100 * s.signal) / (r.session?.sets[0]?.signal ?? 1))}%` }}
                title={percent(s.signal / total)}
              />
            </li>
          );
        })}
      </ol>
      {strongest && (
        <p className="set-caption">
          Heaviest first: {strongest.title},{" "}
          {strongest.loggedKg > 0
            ? `${weight(strongest.loggedKg, unit)} × ${strongest.reps}`
            : `${strongest.reps} reps`}
        </p>
      )}
      {r.from.length > 0 && (
        <dl>
          {r.from.slice(0, 4).map((f) => (
            <div key={f.title}>
              <dt>{f.title}</dt>
              <dd>{percent(f.share)}</dd>
            </div>
          ))}
        </dl>
      )}
      {source && (
        <p className="source">
          Force of this lift: <a href={source.url}>{source.text}</a>
        </p>
      )}
    </div>
  );
}

/** How many of the first sets it takes to pass half of the signal. */
function halfWay(signals: number[]): { sets: number; share: number } {
  const total = signals.reduce((a, b) => a + b, 0);
  let sum = 0;
  for (let i = 0; i < signals.length; i++) {
    sum += signals[i] ?? 0;
    if (sum >= total / 2) return { sets: i + 1, share: sum / total };
  }
  return { sets: signals.length, share: 1 };
}
