import { describe, expect, it } from "vitest";
import { ago, inSteps, nextText, plain, sentence, setText, weeks, weight } from "../../src/app/words";
import { DAY } from "../../src/core/score";

const set = { title: "x", template: "x", family: "x", weightKg: 0, loggedKg: 0, reps: 10, warmup: false };

describe("the words on the page", () => {
  it("say the one thing first", () => {
    expect(sentence({ kind: "since", site: "hip", start: 0 }, 43 * DAY)).toBe(
      "Your hips haven't had a strong set for six weeks.",
    );
    expect(sentence({ kind: "never", site: "spine" }, 0, false, 1.84)).toBe(
      "Your lower spine has never got past 1.8× the force of walking.",
    );
    expect(sentence({ kind: "never", site: "hip" }, 0, false, 1.7)).toContain("Your hips have never got past 1.7×");
    expect(sentence({ kind: "never", site: "hip" }, 0)).toBe("Nothing in this log has loaded your hips.");
    expect(sentence({ kind: "all", shins: true }, 0)).toContain("Your spine, hips and shins have all had a strong set");
    expect(sentence({ kind: "all", shins: false }, 0)).toContain("Your spine and hips have both had a strong set");
    expect(sentence({ kind: "empty" }, 0)).toContain("No workouts yet");
  });
  it("speak of a past month in the past, because later sets don't count there", () => {
    expect(sentence({ kind: "never", site: "hip" }, 0, true, 1.4)).toBe(
      "Your hips had never got past 1.4× the force of walking by then.",
    );
    expect(sentence({ kind: "never", site: "hip" }, 0, true)).toBe(
      "By then, nothing in this log had loaded your hips.",
    );
    expect(sentence({ kind: "since", site: "spine", start: 0 }, 21 * DAY, true)).toBe(
      "Your lower spine hadn't had a strong set for three weeks.",
    );
    expect(sentence({ kind: "all", shins: true }, 0, true)).toContain("had all had a strong set in those two weeks");
  });
  it("say which bone goes quiet next", () => {
    const on = new Date(2027, 0, 12).getTime();
    expect(nextText({ site: "hip", on })).toBe(
      "Next to go quiet: your hips, on 12 January, unless they get another strong set before.",
    );
    expect(nextText({ site: "spine", on })).toContain("unless it gets another");
  });
  it("shorten a name only when nothing is lost", () => {
    expect(
      ["Squat (Barbell)", "Squat (Machine)", "Deadlift (Trap bar)", "Leg Press (Machine)", "T Bar Row"].map(plain),
    ).toEqual(["Squat", "Squat (Machine)", "Deadlift (Trap bar)", "Leg Press", "T Bar Row"]);
    expect(
      ["Romanian Deadlift (Dumbbell)", "Squat (Smith Machine)", "Leg Press Horizontal (Machine)"].map(plain),
    ).toEqual(["Romanian Deadlift (Dumbbell)", "Squat (Smith Machine)", "Leg Press Horizontal"]);
  });
  it("count time the way people do", () => {
    const morning = new Date(2026, 5, 1, 9).getTime();
    expect(ago(morning - 14 * 3_600_000, morning), "last night").toBe("yesterday");
    expect([0.3, 1.2, 9, 15, 100].map((d) => ago(morning, morning + d * DAY))).toEqual([
      "today",
      "yesterday",
      "9 days ago",
      "2 weeks ago",
      "3 months ago",
    ]);
    expect([7, 21, 90].map((d) => weeks(d * DAY))).toEqual(["one week", "three weeks", "3 months"]);
  });
  it("give weights in the lifter's own unit", () => {
    expect(weight(60, "kg")).toBe("60 kg");
    expect(weight(62.5, "kg")).toBe("62.5 kg");
    expect(weight(61.235, "lbs")).toBe("135 lb");
    expect(setText({ ...set, loggedKg: 60, reps: 5 }, "kg")).toBe("60 kg × 5");
    expect(setText(set, "kg")).toBe("10 reps");
    expect(setText({ ...set, reps: 800 }, "kg")).toBe("800 steps on each leg");
  });
  it("set a force next to walking", () => {
    expect([0.4, 0.96, 2.34].map(inSteps)).toEqual(["0.4× walking", "1.0× walking", "2.3× walking"]);
  });
});
