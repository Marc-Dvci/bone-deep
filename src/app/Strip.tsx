import { useEffect, useRef, useState } from "react";
import { contrast, type Reading } from "../core/reading";
import { isStrong, STRONG } from "../core/score";
import { SITES } from "../core/types";
import { Film, WHOLE, type Skeleton } from "../film/film";
import { NAMES, times } from "./words";

const W = 46;
const H = 98;

interface Props {
  skeleton: Skeleton | "failed" | undefined;
  readings: Reading[];
  chosen: number;
  onChoose: (index: number) => void;
  /** The history is still coming in. */
  reads: boolean;
}

/** One small film for each month of training, and under it the highest force on each bone, as bars on one scale with a line at a strong set. */
export function Strip({ skeleton, readings, chosen, onChoose, reads }: Props) {
  const list = useRef<HTMLDivElement>(null);
  const film = useRef<Film>(undefined);
  const [goesOn, setGoesOn] = useState(false);

  useEffect(() => {
    if (!skeleton || skeleton === "failed" || !list.current) return;
    // Two dozen films are slow to draw without a graphics card: once at the start, and again when the history is complete.
    if (reads && film.current) return;
    try {
      film.current ??= new Film(document.createElement("canvas"), skeleton);
    } catch {
      return;
    }
    const scale = Math.min(2, window.devicePixelRatio || 1);
    list.current.querySelectorAll("canvas").forEach((c, i) => {
      const r = readings[i];
      if (!r || !film.current) return;
      film.current.draw(contrast(r), WHOLE, W * scale, H * scale);
      c.width = W * scale;
      c.height = H * scale;
      c.getContext("2d")?.drawImage(film.current.canvas, 0, 0);
    });
  }, [skeleton, readings, reads]);

  useEffect(() => {
    const at = list.current?.children[chosen] as HTMLElement | undefined;
    if (at && list.current) list.current.scrollLeft = at.offsetLeft - list.current.clientWidth + at.clientWidth + 8;
  }, [chosen, readings.length]);

  const top = Math.max(2 * STRONG, ...readings.flatMap((r) => SITES.map((s) => r.sites[s].best?.steps ?? 0)));
  return (
    <div className="months" style={{ ["--strong" as string]: STRONG / top }}>
      <div className="months-names" aria-hidden="true">
        {SITES.map((s) => (
          <span key={s}>{NAMES[s]}</span>
        ))}
        <small>Line: 2×, a strong set</small>
      </div>
      <div
        className={goesOn ? "strip goes-on" : "strip"}
        ref={list}
        role="group"
        aria-label="Months"
        onScroll={(e) => setGoesOn(e.currentTarget.scrollLeft > 8)}
      >
        {readings.map((r, i) => {
          const d = new Date(r.end);
          const isNow = i === readings.length - 1;
          const month = isNow ? "Now" : d.toLocaleDateString("en-GB", { month: "short" });
          const showsYear = !isNow && (d.getMonth() === 0 || i === 0);
          return (
            <button key={r.end} aria-pressed={i === chosen} onClick={() => onChoose(i)}>
              <canvas width={W} height={H} style={{ width: W, height: H }} />
              <span>
                {month}
                {!isNow && (
                  <span className={showsYear ? undefined : "unseen"}>
                    {" "}
                    {showsYear ? `’${String(d.getFullYear()).slice(2)}` : d.getFullYear()}
                  </span>
                )}
              </span>
              {SITES.map((s) => {
                const n = r.sites[s].best?.steps ?? 0;
                return (
                  <span key={s} className={`month-bar${isStrong(n) ? " strong" : ""}`} aria-hidden="true">
                    {n > 0 ? times(n) : "–"}
                    <i style={{ height: `calc(var(--bar) * ${n / top})` }} />
                  </span>
                );
              })}
            </button>
          );
        })}
      </div>
    </div>
  );
}
