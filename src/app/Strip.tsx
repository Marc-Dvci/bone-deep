import { useEffect, useRef, useState } from "react";
import { levels, type Reading } from "../core/reading";
import { Film, WHOLE, type Skeleton } from "../film/film";

const W = 46;
const H = 98;

interface Props {
  skeleton: Skeleton | "failed" | undefined;
  readings: Reading[];
  chosen: number;
  onChoose: (index: number) => void;
}

/** One small film for each month of training. */
export function Strip({ skeleton, readings, chosen, onChoose }: Props) {
  const list = useRef<HTMLDivElement>(null);
  const film = useRef<Film>(undefined);
  const [goesOn, setGoesOn] = useState(false);

  useEffect(() => {
    if (!skeleton || skeleton === "failed" || !list.current) return;
    try {
      film.current ??= new Film(document.createElement("canvas"), skeleton);
    } catch {
      return;
    }
    const scale = Math.min(2, window.devicePixelRatio || 1);
    list.current.querySelectorAll("canvas").forEach((c, i) => {
      const r = readings[i];
      if (!r || !film.current) return;
      film.current.draw(levels(r), WHOLE, W * scale, H * scale);
      c.width = W * scale;
      c.height = H * scale;
      c.getContext("2d")?.drawImage(film.current.canvas, 0, 0);
    });
  }, [skeleton, readings]);

  useEffect(() => {
    const at = list.current?.children[chosen] as HTMLElement | undefined;
    if (at && list.current) list.current.scrollLeft = at.offsetLeft - list.current.clientWidth + at.clientWidth + 8;
  }, [chosen, readings.length]);

  return (
    <div
      className={goesOn ? "strip goes-on" : "strip"}
      ref={list}
      role="group"
      aria-label="Months"
      onScroll={(e) => setGoesOn(e.currentTarget.scrollLeft > 8)}
    >
      {readings.map((r, i) => {
        const d = new Date(r.end);
        const month = d.toLocaleDateString("en-GB", { month: "short" });
        const showsYear = d.getMonth() === 0 || i === 0;
        return (
          <button key={r.end} aria-pressed={i === chosen} onClick={() => onChoose(i)}>
            <canvas width={W} height={H} style={{ width: W, height: H }} />
            <span>
              {month}
              <span className={showsYear ? undefined : "unseen"}>
                {" "}
                {showsYear ? `’${String(d.getFullYear()).slice(2)}` : d.getFullYear()}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
