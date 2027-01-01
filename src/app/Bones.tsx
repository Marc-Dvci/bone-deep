import { sourceOf, type Basis } from "../core/model";
import type { Reading, SiteReading } from "../core/reading";
import { isStrong, STRONG } from "../core/score";
import { SITES, type Site } from "../core/types";
import { ago, day, inSteps, NAMES, setText, times, type Unit } from "./words";

interface Props {
  reading: Reading;
  /** The reading of a past month. */
  past: boolean;
  unit: Unit;
  open?: Site;
  /** The bone that the headline is about. */
  quiet?: Site;
  onOpen: (site: Site | undefined) => void;
}

export function Bones({ reading, past, unit, open, quiet, onOpen }: Props) {
  return (
    <div className="bones">
      <div className="bones-head" aria-hidden="true">
        <span>Bone</span>
        <span>{past ? "Highest force that month" : "Highest force in 28 days"}</span>
        <span>Last strong set, 2× walking or more</span>
      </div>
      {SITES.map((site) => {
        const r = reading.sites[site];
        const isOpen = open === site;
        return (
          <div key={site} className={site === quiet ? "bone is-quiet" : "bone"}>
            <button className="bone-row" aria-expanded={isOpen} onClick={() => onOpen(isOpen ? undefined : site)}>
              <span>{NAMES[site]}</span>
              <span>
                {r.best ? inSteps(r.best.steps) : "None"}
                {r.best && <small>{r.best.set.title}</small>}
              </span>
              <span>
                {r.strong ? (
                  <>
                    {past
                      ? day(r.strong.start)
                      : ago(r.strong.start, reading.end).replace(/^./, (c) => c.toUpperCase())}
                    <small>
                      {r.strong.set.title}, {times(r.strong.steps)}
                    </small>
                  </>
                ) : past ? (
                  "None by then"
                ) : (
                  "None in this log"
                )}
              </span>
              <svg viewBox="0 0 12 12" aria-hidden="true">
                <path d="M2.5 4.5 6 8l3.5-3.5" />
              </svg>
            </button>
            {isOpen && <Lifts r={r} past={past} unit={unit} />}
          </div>
        );
      })}
    </div>
  );
}

const SHOWN = 7;

/** Where a force comes from, in a word that links to its source. */
const HOW: Record<Basis, string> = {
  studied: "studied",
  near: "nearest study",
  lever: "lever model",
  estimate: "estimate",
};

function Lifts({ r, past, unit }: { r: SiteReading; past: boolean; unit: Unit }) {
  const days = past ? "that month" : "the last 28 days";
  if (r.lifts.length === 0) return <p className="detail">No set of {days} reached this bone.</p>;
  const top = Math.max(STRONG + 0.5, r.lifts[0]?.steps ?? 0);
  return (
    <div className="detail" style={{ ["--top" as string]: top, ["--rows" as string]: Math.min(SHOWN, r.lifts.length) }}>
      <p>
        What each of your lifts {past ? "did" : "does"} here, at its highest force of {days}.
      </p>
      <ol className="lifts">
        {r.lifts.slice(0, SHOWN).map((h) => {
          const source = sourceOf(h.set.family, r.site);
          return (
            <li key={h.set.template}>
              <span className="lift-name">
                {h.set.title}
                <small>
                  {setText(h.set, unit)}
                  {h.set.guess && ", my guess from its muscle and equipment"}
                  {source && !h.set.guess && (
                    <>
                      {", "}
                      <a href={source.url} title={source.text}>
                        {HOW[source.basis]}
                      </a>
                    </>
                  )}
                </small>
              </span>
              <span className="lift-bar" style={{ ["--steps" as string]: h.steps }}>
                <i className={isStrong(h.steps) ? "strong" : ""} />
                <b>{times(h.steps)}</b>
              </span>
            </li>
          );
        })}
        <li className="scale" aria-hidden="true">
          <span />
          <span className="lift-bar">
            <em style={{ ["--steps" as string]: 1 }}>walking</em>
            <em style={{ ["--steps" as string]: STRONG }}>strong</em>
          </span>
        </li>
      </ol>
    </div>
  );
}
