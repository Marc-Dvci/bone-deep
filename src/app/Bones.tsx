import { sourceOf, type Basis } from "../core/model";
import type { Hit, Reading, SiteReading } from "../core/reading";
import { STRONG } from "../core/score";
import { SITES, type Site } from "../core/types";
import { ago, inSteps, NAMES, setText, type Unit } from "./words";

interface Props {
  reading: Reading;
  unit: Unit;
  open?: Site;
  onOpen: (site: Site | undefined) => void;
}

export function Bones({ reading, unit, open, onOpen }: Props) {
  return (
    <div className="bones">
      <div className="bones-head" aria-hidden="true">
        <span>Bone</span>
        <span>Hardest set in 28 days</span>
        <span>Last strong set</span>
      </div>
      {SITES.map((site) => {
        const r = reading.sites[site];
        const isOpen = open === site;
        return (
          <div key={site} className="bone">
            <button className="bone-row" aria-expanded={isOpen} onClick={() => onOpen(isOpen ? undefined : site)}>
              <span>{NAMES[site]}</span>
              <span>{r.best ? inSteps(r.best.steps) : "Nothing yet"}</span>
              <span>
                {r.strong ? `${r.strong.set.title}, ${ago(r.strong.start, reading.end)}` : "None in this log"}
              </span>
              <svg viewBox="0 0 12 12" aria-hidden="true">
                <path d="M2.5 4.5 6 8l3.5-3.5" />
              </svg>
            </button>
            {isOpen && <Lifts r={r} unit={unit} />}
          </div>
        );
      })}
    </div>
  );
}

const SHOWN = 7;

function Lifts({ r, unit }: { r: SiteReading; unit: Unit }) {
  if (r.lifts.length === 0) return <p className="detail">No set of the last 28 days reached this bone.</p>;
  const top = Math.max(STRONG + 0.5, r.lifts[0]?.steps ?? 0);
  return (
    <div className="detail" style={{ ["--top" as string]: top, ["--rows" as string]: Math.min(SHOWN, r.lifts.length) }}>
      <p>What each of your lifts does here, at its hardest set of the last 28 days.</p>
      <ol className="lifts">
        {r.lifts.slice(0, SHOWN).map((h) => (
          <li key={h.set.template}>
            <span className="lift-name">
              {h.set.title}
              <small>{setText(h.set, unit)}</small>
            </span>
            <span className="lift-bar">
              <i className={h.steps >= STRONG ? "strong" : ""} style={{ ["--steps" as string]: h.steps }} />
            </span>
            <b>{inSteps(h.steps)}</b>
          </li>
        ))}
        <li className="scale" aria-hidden="true">
          <span />
          <span className="lift-bar">
            <em style={{ ["--steps" as string]: 1 }}>walking</em>
            <em style={{ ["--steps" as string]: STRONG }}>strong</em>
          </span>
        </li>
      </ol>
      <Source hit={r.lifts[0]} site={r.site} />
    </div>
  );
}

const HOW: Record<Basis, string> = {
  studied: "From a study of this lift:",
  near: "From the closest activity studied:",
  lever: "Calculated with a",
};

function Source({ hit, site }: { hit: Hit | undefined; site: Site }) {
  const source = hit && sourceOf(hit.set.family, site);
  if (!source) return null;
  return (
    <p className="source">
      {hit.set.title}: {HOW[source.basis].replace(/^./, (c) => c.toLowerCase())}{" "}
      <a href={source.url}>{source.basis === "lever" ? "lever model of the body" : source.text}</a>
    </p>
  );
}
