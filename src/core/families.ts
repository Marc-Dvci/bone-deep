/** What the app needs to know about an exercise to turn a logged set into a load on bone. */
export interface Exercise {
  title: string;
  /** Key of the load table. */
  family: string;
  /** Hevy lifters log one dumbbell; the body carries both. */
  implements?: 2;
  /** Each leg does its own repetitions. */
  oneLeg?: true;
  /** The logged weight is help, not load. */
  assisted?: true;
  /** Worked out from the muscle and the equipment, because the name says nothing. */
  guess?: true;
}

/** Load family by exercise name. The first rule that matches wins; anything else is "light". */
const RULES: readonly (readonly [string, RegExp])[] = [
  ["jump", /box jump|frog jumps|jump squat|jumping lunge|broad jump|depth jump|drop jump|pogo|\bhops?\b/],
  ["hop", /jump rope|skipping|burpee|jumping jack/],
  ["run", /^running|sprint|treadmill|jogging/],
  ["walk", /^walking$|hiking/],
  ["stairs", /stair/],
  [
    "none",
    /sled|hiit|aerobics|^(cycling|spinning|recumbent bike|air bike|elliptical|swimming|ski erg|skiing|snowboarding|skating|climbing|boxing|battle ropes|stretching|warm up|yoga|pilates|downward dog)/,
  ],
  ["rowing", /rowing machine/],
  ["olympic", /clean|snatch|high pull|split jerk|press under|jump shrug/],
  ["thruster", /thruster|wall ball|squat and press/],
  ["swing", /swing/],
  ["carry", /farmer|suitcase carry|get up/],
  ["good_morning", /good morning|romanian|\brdl\b|straight leg deadlift|stiff leg|pull through/],
  ["deadlift", /deadlift|rack pull/],
  ["leg_press", /leg press/],
  ["hack_squat", /hack squat|pendulum|belt squat|squat \(machine\)/],
  ["step_up", /step ?-?up/],
  ["lunge", /lunge|split squat|curtsy|pistol/],
  ["front_squat", /goblet|squat \(dumbbell\)|squat \(kettlebell\)|zercher|front squat|overhead squat/],
  ["light", /wall sit|squat \(suspension\)|squat row|sissy/],
  ["squat", /squat/],
  ["hip_thrust", /hip thrust|glute bridge|frog pumps/],
  ["leg_extension", /leg extension|single leg extensions/],
  ["leg_curl", /leg curl|nordic|glute ham/],
  ["hip_abduction", /hip abduction|lateral leg raises|lateral band|clamshell|fire hydrants/],
  ["hip_adduction", /hip adduction/],
  ["hip_extension", /kickback \(machine\)|kickback on floor|rear kick|cable glute kickbacks|bird dog/],
  ["back_extension", /back extension|hyperextension|superman/],
  ["calf_seated", /seated calf|calf (press|extension)/],
  ["calf_raise", /calf/],
  ["press_seated", /seated overhead|shoulder press \((dumbbell|machine)|seated shoulder|arnold|overhead press \(smith/],
  ["light", /upright row|front raise|lateral raise|y raise|plate raise/],
  [
    "row_supported",
    /chest supported|seal row|seated cable row|seated row|iso-lateral (low )?row|single arm cable row|inverted row|row \(suspension\)|dumbbell row|high row/,
  ],
  ["row", /\brows?\b/],
  ["press_standing", /overhead press|military|push press|kettlebell shoulder press|landmine press|strict press/],
  ["push_up", /push ?-?up|plank|bear crawl|mountain climber|handstand|shoulder taps|spiderman|ab wheel/],
  ["dip", /dip/],
  ["bench", /bench press|chest press|floor press|jm press|squeeze press|hex press/],
  [
    "pull_up",
    /pull ?-?up|chin ?-?up|pulldown|dead hang|muscle up|vertical traction|hanging|toes to bar|front lever|parallel bars|l-sit/,
  ],
  [
    "sit_up",
    /crunch|sit ?-?up|v up|toe touch|jack ?knife|hollow|russian|elbow to knee|scissors|flutter|leg raise|knee raise|dragon|heel taps/,
  ],
  ["shrug", /shrug/],
];

const ONE_HAND =
  /single arm|one arm|goblet|sumo|pullover|snatch|side bend|suitcase|hip thrust|glute bridge|frog pumps|triceps extension|kickback|dumbbell row|bent over row \(dumbbell\)|swing|wide-elbow/;
const ONE_LEG = /lunge|split squat|step ?-?up|pistol|curtsy|single leg|one leg/;

/** What lifters call these in French, Spanish, Portuguese, Italian and German, for the exercises they name themselves. The first match wins. */
const ABROAD: readonly (readonly [RegExp, string])[] = [
  [/soulevé de terre|peso muerto|levantamento terra|stacco|kreuzheben/, "deadlift"],
  [/presse à cuisses|prensa|pressa|beinpresse/, "leg press"],
  [/(búlgar|bulgar|bulgár)/, "split squat"],
  [/fentes?\b|zancada|estocada|afundo|affond|ausfallschritt/, "lunge"],
  [/hanches|cadera|pélvic|pelvic|bassin|hüftheben/, "hip thrust"],
  [/sentadilla|agachamento|kniebeuge/, "squat"],
  [/développé militaire|press militar|desenvolvimento|lento avanti|schulterdrücken/, "overhead press"],
  [/mollet|gemelo|pantorrilla|panturrilha|polpacc|wadenheben/, "calf raise"],
  [/extensions? (de |des |aux )?jambes|extensión de (cuádriceps|piernas)|extensora|beinstrecker/, "leg extension"],
  [/ischio|femoral|flexora|beinbeuger/, "leg curl"],
  [/extensions? lombaires|lombaires|hiperextens|rückenstrecker/, "back extension"],
  [/tirage horizontal|\bremo\b|remada|rematore|rudern|rowing/, "row"],
  [/corde à sauter|\bcomba\b|saltar la cuerda|pular corda|seilspringen/, "jump rope"],
  [/sauts? sur|salto al caj|salto na caixa|kastensprung/, "box jump"],
  [/course à pied|\bcorrer\b|carrera|corrida|\bcorsa\b|\blaufen\b|joggen/, "running"],
];
const ROMANIAN = /roumain|rumano|romeno|rumeno|rumänisch|jambes tendues|piernas rígidas/;
const SEATED = /assis|sentad|seduto|sitzend|machine|máquina|macchina|maschine|poulie|polea|polia|cavo|kabel/;

/** A title in English as far as the table goes, or as it was. */
function english(t: string): string {
  const word = ABROAD.find(([pattern]) => pattern.test(t))?.[1];
  if (!word) return t;
  if (word === "deadlift" && ROMANIAN.test(t)) return "romanian deadlift";
  if (word === "row" && (SEATED.test(t) || /horizontal/.test(t))) return "seated row";
  return word;
}

/** Without a name to go by, the muscle and the equipment leave few lifts to choose from. The lighter one for the bones wins. */
const GUESS: Record<string, Record<string, string>> = {
  quadriceps: { barbell: "squat", machine: "leg_press", dumbbell: "front_squat", kettlebell: "front_squat" },
  hamstrings: { barbell: "good_morning", dumbbell: "good_morning", machine: "leg_curl" },
  glutes: { barbell: "hip_thrust", machine: "hip_thrust" },
  lower_back: { barbell: "deadlift", dumbbell: "deadlift", machine: "back_extension", none: "back_extension" },
  upper_back: { barbell: "row", machine: "row_supported", dumbbell: "row_supported" },
  calves: { barbell: "calf_raise", machine: "calf_raise", dumbbell: "calf_raise", none: "calf_raise" },
  shoulders: { barbell: "press_standing" },
};

/** An exercise that the lifter made, by its name in any of six languages, or else by what Hevy knows about it. */
export function classifyOwn(title: string, equipment = "none", muscle = ""): Exercise {
  const named = { ...classify(english(title.toLowerCase()), equipment), title };
  if (named.family !== "light") return named;
  const family = GUESS[muscle]?.[equipment];
  return family ? { ...named, family, guess: true } : named;
}

export function classify(title: string, equipment?: string): Exercise {
  const t = title.toLowerCase();
  const family = RULES.find(([, pattern]) => pattern.test(t))?.[0] ?? "light";
  const e: Exercise = { title, family };
  if ((/dumbbell|farmer/.test(t) || equipment === "dumbbell") && !ONE_HAND.test(t)) e.implements = 2;
  if (ONE_LEG.test(t)) e.oneLeg = true;
  if (/assisted/.test(t)) e.assisted = true;
  return e;
}
