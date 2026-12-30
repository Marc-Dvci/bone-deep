/**
 * Builds data/model.json, the force of each exercise on each bone: node scripts/build_model.ts
 *
 * A line is `measured` when a study gives the force of that lift, `near` when it is taken from the closest activity that was measured,
 * and `lever` when it comes from the model below. Forces are in body weights (BW), and external weight is in body weights too.
 */
import { writeFileSync } from "node:fs";

type Basis = "measured" | "near" | "lever";
interface Line {
  body: number;
  external: number;
  basis: Basis;
  source: string;
}
const round = (x: number) => Number(x.toFixed(2));
const line = (body: number, external: number, basis: Basis, source: string): Line => ({
  body: round(body),
  external: round(external),
  basis,
  source,
});
const sin = (degrees: number) => Math.sin((degrees * Math.PI) / 180);
const cos = (degrees: number) => Math.cos((degrees * Math.PI) / 180);

const sources = {
  walkSpine: {
    text: "Cappozzo 1984, walking at several speeds: 1.0 to 2.5 body weights at L3-L4",
    url: "https://pubmed.ncbi.nlm.nih.gov/6481513/",
  },
  squatSpine: {
    text: "Cappozzo 1985, half-squats with 0.8 to 1.6 body weights on the bar: 6 to 10 body weights at L3-L4",
    url: "https://pubmed.ncbi.nlm.nih.gov/4068969/",
  },
  swingSpine: {
    text: "McGill and Marshall 2012, swing with 16 kg: about 3,200 N",
    url: "https://pubmed.ncbi.nlm.nih.gov/21997449/",
  },
  bridge: {
    text: "Takeshita 2022, bridging: 1.5 to 2.0 body weights at the lumbar spine",
    url: "https://pubmed.ncbi.nlm.nih.gov/35677781/",
  },
  machines: {
    text: "Haffer 2022, seven people with force sensors in an artificial hip, on gym machines",
    url: "https://pubmed.ncbi.nlm.nih.gov/35402408/",
  },
  physio: {
    text: "Schwachmeyer 2013, six people with force sensors in an artificial hip, one-legged bridging",
    url: "https://pubmed.ncbi.nlm.nih.gov/24204977/",
  },
  stairs: {
    text: "Bergmann 2001, four people with force sensors in an artificial hip, stairs",
    url: "https://pubmed.ncbi.nlm.nih.gov/11410170/",
  },
  jog: {
    text: "Bergmann 1993, jogging with force sensors in an artificial hip: 5.5 body weights",
    url: "https://pubmed.ncbi.nlm.nih.gov/8349721/",
  },
  jumps: {
    text: "Bassey 1997, force in the thigh bone during jumps: about twice the force from the ground",
    url: "https://pubmed.ncbi.nlm.nih.gov/9119820/",
  },
  knee: {
    text: "Kutzner 2010, five people with force sensors in an artificial knee",
    url: "https://pubmed.ncbi.nlm.nih.gov/20537336/",
  },
  runKnee: {
    text: "Saxby 2016, 60 people running: 3 to 8 body weights at the knee",
    url: "https://doi.org/10.1016/j.gaitpost.2016.06.014",
  },
  squatKnee: {
    text: "Escamilla 1998, twelve-repetition squats and leg presses: about 3,100 N at the knee",
    url: "https://pubmed.ncbi.nlm.nih.gov/9565938/",
  },
  lever: {
    text: "Lever model of the trunk and the hip, checked against the measured lifts",
    url: "/method.html#levers",
  },
} as const;

/** Lever model of the lower spine: the back muscles pull 6 cm behind the disc and hold the trunk and the weight in front of it. */
const MUSCLE = 0.06;
const TRUNK = { share: 0.6, centre: 0.28 };
/** `lean` is the trunk's angle from upright, `arm` the horizontal distance from the lower spine to the weight, in metres. */
export const spine = (lean: number, arm: number): [number, number] => [
  (TRUNK.share * TRUNK.centre * sin(lean)) / MUSCLE + TRUNK.share * cos(lean),
  arm / MUSCLE + cos(lean),
];
/** Lever model of one hip in a two-legged lift: half the moment of the upper body and of the weight, and half their weight. */
const UPPER = { share: 0.68, centre: 0.33 };
export const hip = (lean: number, arm: number): [number, number] => [
  (UPPER.share * UPPER.centre * sin(lean)) / 2 / MUSCLE + UPPER.share / 2,
  arm / 2 / MUSCLE + 0.5,
];
const SHOULDERS = 0.45;
const lever = ([body, external]: [number, number], source: keyof typeof sources = "lever", basis: Basis = "lever") =>
  line(body, external, basis, source);

/** Force at the hip in walking: the mean of three studies with sensors inside the joint (2.38, 2.66 and 3.03). */
const walking = { spine: 1.75, hip: 2.69, shin: 2.61 };
/** Haffer reports forces next to walking in the same people (3.03 BW), so they are carried over as a share of walking. */
const haffer = (body: number, external: number) =>
  line((body / 3.03) * walking.hip, (external / 3.03) * walking.hip, "measured", "machines");

const squatSpine = line(2, 5, "measured", "squatSpine"); // the straight line through 6 BW at 0.8 and 10 BW at 1.6
const kneeSquat = line(2.53, 0.6, "measured", "squatKnee"); // 2.53 BW without load (Kutzner), about 3,100 N with a twelve-repetition weight
const kneeLike = { ...kneeSquat, basis: "near" as const };
/** One leg does the work: hip moments of about 0.17 BW·m in lunges, and most of the weight on that leg. */
const oneLegHip = line(0.17 / MUSCLE + 0.7, 0.14 / MUSCLE + 0.7, "lever", "lever");

const loads: Record<string, Partial<Record<"spine" | "hip" | "shin", Line>>> = {
  squat: { spine: squatSpine, hip: lever(hip(35, SHOULDERS * sin(35) + 0.03)), shin: kneeSquat },
  front_squat: {
    spine: lever(spine(20, SHOULDERS * sin(20) + 0.1)),
    hip: lever(hip(25, SHOULDERS * sin(25) + 0.08)),
    shin: kneeLike,
  },
  hack_squat: { spine: line(0.6, 1, "lever", "lever"), hip: lever(hip(15, 0.15)), shin: kneeLike },
  thruster: {
    spine: lever(spine(20, SHOULDERS * sin(20) + 0.1)),
    hip: lever(hip(25, SHOULDERS * sin(25) + 0.08)),
    shin: kneeLike,
  },
  deadlift: { spine: lever(spine(65, 0.36)), hip: lever(hip(65, 0.35)) },
  good_morning: { spine: lever(spine(75, 0.42)), hip: lever(hip(75, 0.42)) },
  olympic: { spine: lever(spine(60, 0.36)), hip: lever(hip(60, 0.35)), shin: kneeLike },
  swing: { spine: lever(spine(65, 0.36), "swingSpine"), hip: lever(hip(65, 0.4)) },
  row: { spine: lever(spine(60, 0.34)), hip: lever(hip(60, 0.34)) },
  row_supported: { spine: lever(spine(5, 0.08)) },
  back_extension: { spine: lever(spine(90, 0.35)), hip: lever(hip(90, 0.4)) },
  press_standing: { spine: lever(spine(5, 0.06)) },
  press_seated: { spine: lever(spine(0, 0.03)) },
  carry: {
    spine: lever(spine(3, 0.03)),
    hip: line(walking.hip, 1.6, "lever", "lever"),
    shin: line(walking.shin, 1.4, "lever", "lever"),
  },
  shrug: { spine: lever(spine(5, 0.03)) },
  lunge: { spine: lever(spine(10, 0.08)), hip: oneLegHip, shin: line(3.46, 1.5, "near", "knee") },
  step_up: { spine: lever(spine(15, 0.08)), hip: oneLegHip, shin: line(3.46, 1.5, "near", "knee") },
  stairs: { hip: line(2.6, 1, "measured", "stairs"), shin: line(3.46, 1, "measured", "knee") },
  hip_thrust: { spine: line(1.75, 3.3, "near", "bridge"), hip: line(3.03 / 2, 2.1, "near", "physio") },
  leg_press: { hip: haffer(0.67, 1.72), shin: line(0.3, 2, "measured", "squatKnee") },
  leg_extension: { hip: haffer(0.7, 1.4), shin: line(0.2, 3, "near", "squatKnee") },
  leg_curl: { hip: haffer(0.07, 4.3) },
  calf_raise: { shin: line(2.1, 2.1, "lever", "lever") },
  calf_seated: { shin: line(0.2, 1.7, "lever", "lever") },
  walk: {
    spine: line(walking.spine, 0, "measured", "walkSpine"),
    hip: line(walking.hip, 0, "measured", "stairs"),
    shin: line(walking.shin, 0, "measured", "knee"),
  },
  // On the feet, the spine follows the force from the ground: about twice a walking step in running, and three times in a landing.
  run: {
    spine: line(2 * walking.spine, 0, "near", "walkSpine"),
    hip: line(5.5, 0, "measured", "jog"),
    shin: line(5.5, 0, "measured", "runKnee"),
  },
  hop: {
    spine: line(2 * walking.spine, 0, "near", "walkSpine"),
    hip: line(5, 0, "near", "jumps"),
    shin: line(5.5, 0, "near", "runKnee"),
  },
  jump: {
    spine: line(3 * walking.spine, 5, "near", "walkSpine"),
    hip: line(6, 4, "near", "jumps"),
    shin: line(6.5, 4, "near", "runKnee"),
  },
};

/** The programme that stands for 100%: LIFTMOR, twice a week, five sets of five, weights from the strength table. */
const trial = {
  bodyWeightKg: 63.1,
  sessionsPerWeek: 2,
  sets: [
    { family: "deadlift", weightKg: 0, reps: 25 },
    { family: "squat", weightKg: 0, reps: 25 },
    { family: "press_standing", weightKg: 0, reps: 25 },
    { family: "jump", weightKg: 0, reps: 25 },
  ],
};

/** Typical one-repetition maximum halfway through a programme, as a share of body weight, for women over 50; then the other groups. */
const strength = {
  oneRepMax: {
    squat: 0.75,
    front_squat: 0.6,
    hack_squat: 0.9,
    deadlift: 0.9,
    good_morning: 0.7,
    row: 0.45,
    row_supported: 0.5,
    back_extension: 0.3,
    press_standing: 0.3,
    press_seated: 0.3,
    lunge: 0.4,
    step_up: 0.4,
    hip_thrust: 1,
    leg_press: 1.4,
    leg_extension: 0.5,
    leg_curl: 0.35,
    calf_raise: 0.8,
    calf_seated: 0.6,
    bench: 0.45,
    pull_up: 0.5,
    olympic: 0.5,
    light: 0.2,
  },
  group: { "woman 50+": 1, "woman under 50": 1.35, "man 50+": 1.4, "man under 50": 1.75 },
};
for (const s of trial.sets)
  s.weightKg = round(0.85 * ((strength.oneRepMax as Record<string, number>)[s.family] ?? 0) * trial.bodyWeightKg);

writeFileSync("data/model.json", JSON.stringify({ walking, trial, strength, loads, sources }, null, 1) + "\n");
console.log(Object.keys(loads).length, "families written");
