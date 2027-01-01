import { describe, expect, it } from "vitest";
import { ago, inSteps, sentence, setText, weeks, weight } from "../../src/app/words";
import { DAY } from "../../src/core/score";

const set = { title: "x", template: "x", family: "x", weightKg: 0, loggedKg: 0, reps: 10, warmup: false };

describe("the words on the page", () => {
  it("say the one thing first", () => {
    expect(sentence({ kind: "since", site: "hip", start: 0 }, 43 * DAY)).toBe(
      "Your hips haven't had a strong set for six weeks.",
    );
    expect(sentence({ kind: "never", site: "spine" }, 0)).toBe(
      "Your lower spine hasn't had one strong set in this log.",
    );
    expect(sentence({ kind: "all", shins: true }, 0)).toContain("Your spine, hips and shins have all had a strong set");
    expect(sentence({ kind: "all", shins: false }, 0)).toContain("Your spine and hips have both had a strong set");
    expect(sentence({ kind: "empty" }, 0)).toContain("No workouts yet");
  });
  it("speak of a past month in the past, because later sets don't count there", () => {
    expect(sentence({ kind: "never", site: "hip" }, 0, true)).toBe("Your hips hadn't had one strong set by then.");
    expect(sentence({ kind: "since", site: "spine", start: 0 }, 21 * DAY, true)).toBe(
      "Your lower spine hadn't had a strong set for three weeks.",
    );
    expect(sentence({ kind: "all", shins: true }, 0, true)).toContain("had all had a strong set in those two weeks");
  });
  it("count time the way people do", () => {
    expect([0.5, 1.2, 9, 15, 100].map((d) => ago(0, d * DAY))).toEqual([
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
