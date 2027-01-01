import { useEffect, useMemo, useRef, useState } from "react";
import { levels, type Reading } from "../core/reading";
import { SITES, type Site } from "../core/types";
import { Film, loadSkeleton, WHOLE, type Skeleton, type View } from "../film/film";
import { inSteps, NAMES } from "./words";

/** Where the film goes when a bone is chosen. */
const CLOSE: Record<Site, View> = {
  spine: { turn: Math.PI / 2, x: -0.02, y: 0.2, half: 0.34 },
  hip: { turn: 0, x: 0, y: -0.03, half: 0.33 },
  shin: { turn: 0, x: 0, y: -0.66, half: 0.36 },
};
/** Where each label points on the whole film, in half-body units, and the edge its text sits on. */
const POINTS: Record<Site, { x: number; y: number; edge: "left" | "right" }> = {
  spine: { x: 0.035, y: 0.25, edge: "right" },
  hip: { x: 0.105, y: -0.02, edge: "right" },
  shin: { x: -0.09, y: -0.68, edge: "left" },
};

export const useSkeleton = (): Skeleton | "failed" | undefined => {
  const [skeleton, set] = useState<Skeleton | "failed">();
  useEffect(() => {
    loadSkeleton("/skeleton.bin").then(set, () => set("failed"));
  }, []);
  return skeleton;
};

const ease = (t: number) => 1 - (1 - t) ** 3;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

interface Props {
  skeleton: Skeleton | "failed" | undefined;
  reading: Reading;
  chosen?: Site;
  onChoose: (site: Site | undefined) => void;
  label: string;
  /** Without a body weight or a workout, the film shows a skeleton and no figures. */
  blank?: boolean;
  /** The bone that the headline is about. */
  quiet?: Site;
}

export function FilmView({ skeleton, reading, chosen, onChoose, label, blank, quiet }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const film = useRef<Film>(undefined);
  const shown = useRef<{ view: View; signal: number[] }>({ view: WHOLE, signal: [0, 0, 0] });
  const [failed, setFailed] = useState(false);
  const [size, setSize] = useState<[number, number]>([0, 0]);
  const signal = useMemo(() => levels(reading), [reading]);

  useEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(
      ([e]) => e && setSize([Math.round(e.contentRect.width), Math.round(e.contentRect.height)]),
    );
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    const [w, h] = size;
    if (!skeleton || skeleton === "failed" || !canvas.current || w === 0 || h === 0) return;
    const paper = canvas.current;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    const from = shown.current;
    const to = { view: chosen ? CLOSE[chosen] : WHOLE, signal };
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    let frame = 0;
    const step = (time: number) => {
      try {
        film.current ??= new Film(paper, skeleton);
      } catch {
        setFailed(true);
        return;
      }
      const t = still ? 1 : ease(Math.min(1, Math.max(0, time - start) / 650));
      const view: View = {
        turn: mix(from.view.turn, to.view.turn, t),
        x: mix(from.view.x, to.view.x, t),
        y: mix(from.view.y, to.view.y, t),
        half: mix(from.view.half, to.view.half, t),
      };
      shown.current = { view, signal: to.signal.map((s, i) => mix(from.signal[i] ?? 0, s, t)) };
      film.current.draw(shown.current.signal, view, Math.round(w * scale), Math.round(h * scale));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [signal, chosen, size, skeleton]);

  const place = (site: Site) => {
    const [w, h] = size;
    const p = POINTS[site];
    const unit = h / 2 / WHOLE.half;
    return { left: w / 2 + p.x * unit, top: h / 2 - p.y * unit, edge: p.edge };
  };

  return (
    <div className="film" ref={box}>
      <canvas ref={canvas} role="img" aria-label={blank ? "X-ray of a skeleton" : describe(reading)} />
      <span className="lead" aria-hidden="true">
        R
      </span>
      {!blank && (
        <span className="stamp">
          28 days to
          <br />
          {label}
        </span>
      )}
      {(failed || skeleton === "failed") && (
        <p className="film-failed">This browser can't draw the film. The readings beside it are complete.</p>
      )}
      {!blank && !chosen && size[0] > 0 && (
        <div className="marks">
          {SITES.map((site) => {
            const p = place(site);
            const best = reading.sites[site].best;
            const style = p.edge === "right" ? { left: p.left, right: 0 } : { left: 0, width: p.left };
            return (
              <button
                key={site}
                className={`mark mark-${p.edge}${site === quiet ? " is-quiet" : ""}`}
                style={{ top: p.top, ...style }}
                onClick={() => onChoose(site)}
              >
                <i />
                <span>
                  {NAMES[site]} <b>{best ? inSteps(best.steps) : "not reached"}</b>
                </span>
              </button>
            );
          })}
        </div>
      )}
      {chosen && (
        <button className="whole" onClick={() => onChoose(undefined)}>
          Whole skeleton
        </button>
      )}
    </div>
  );
}

const describe = (r: Reading): string => {
  const one = (s: Site) => `${NAMES[s].toLowerCase()} ${inSteps(r.sites[s].best?.steps ?? 0)}`;
  return `X-ray of a skeleton lit by training. Highest force in 28 days: ${SITES.map(one).join(", ")}.`;
};
