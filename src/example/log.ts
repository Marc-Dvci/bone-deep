import type { HevyWorkout } from "../core/convert";
import { DAY } from "../core/score";

/** The example log: fourteen months of one lifter's training, written as Hevy would return it, ending today. */
export const EXAMPLE_BODY_KG = 64;

const ID = {
  squat: ["D04AC939", "Squat (Barbell)"],
  rdl: ["2B4B7310", "Romanian Deadlift (Barbell)"],
  bench: ["79D0BB3A", "Bench Press (Barbell)"],
  ohp: ["7B8D84E8", "Overhead Press (Barbell)"],
  row: ["55E6546F", "Bent Over Row (Barbell)"],
  pulldown: ["6A6C31A5", "Lat Pulldown (Cable)"],
  cable: ["0393F233", "Seated Cable Row - V Grip (Cable)"],
  legPress: ["C7973E0E", "Leg Press (Machine)"],
  legExt: ["75A4F6C4", "Leg Extension (Machine)"],
  legCurl: ["11A123F3", "Seated Leg Curl (Machine)"],
  curl: ["37FCC2BB", "Bicep Curl (Dumbbell)"],
  lateral: ["422B08F1", "Lateral Raise (Dumbbell)"],
  lunge: ["B537D09F", "Lunge (Dumbbell)"],
} as const;
type Name = keyof typeof ID;

/** Weight in kilograms, to the plate. */
const plate = (kg: number, step = 2.5) => Math.max(step, Math.round(kg / step) * step);

export function exampleLog(now: number): HevyWorkout[] {
  const out: HevyWorkout[] = [];
  const end = new Date(now);
  const today = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  const DAYS = 425;
  const add = (ago: number, title: string, lifts: [Name, number, number, number][]) => {
    const start = today - ago * DAY + 17.5 * 3_600_000 - (ago === 0 ? DAY / 2 : 0);
    out.push({
      id: `example-${ago}`,
      title,
      start_time: new Date(start).toISOString(),
      exercises: lifts.map(([name, sets, reps, kg]) => ({
        title: ID[name][1],
        exercise_template_id: ID[name][0],
        sets: Array.from({ length: sets }, () => ({ type: "normal", weight_kg: kg, reps })),
      })),
    });
  };
  for (let ago = DAYS; ago >= 1; ago--) {
    const t = (DAYS - ago) / DAYS;
    const week = Math.floor((DAYS - ago) / 7);
    const weekday = (DAYS - ago) % 7;
    if (week === 33 || week === 34) continue; // two weeks away in summer
    const up = (from: number, to: number) => plate(from + (to - from) * t);
    const dumbbell = (from: number, to: number) => plate(from + (to - from) * t, 1);
    // Months 1 to 4 on machines, 5 to 11 with a barbell, then the squat rack is left alone for five weeks.
    const barbell = week >= 16 && ago > 36;
    if (weekday === 0)
      add(ago, "Push", [
        ["bench", 4, 8, up(27.5, 42.5)],
        ["ohp", 3, 8, up(17.5, 27.5)],
        ["lateral", 3, 12, dumbbell(5, 8)],
      ]);
    if (weekday === 2)
      add(ago, "Pull", [
        [week >= 16 ? "row" : "cable", 4, 8, up(27.5, 42.5)],
        ["pulldown", 3, 10, up(30, 45)],
        ["curl", 3, 12, dumbbell(6, 10)],
      ]);
    if (weekday === 4 && week % 9 !== 7)
      add(
        ago,
        "Legs",
        barbell
          ? [
              ["squat", 4, 6, up(27.5, 62.5)],
              ["rdl", 3, 8, up(27.5, 57.5)],
              ["lunge", 2, 10, dumbbell(6, 14)],
            ]
          : [
              ["legPress", 3, 12, up(60, 110)],
              ["legExt", 3, 12, up(20, 40)],
              ["legCurl", 3, 12, up(17.5, 32.5)],
            ],
      );
  }
  return out.reverse();
}
