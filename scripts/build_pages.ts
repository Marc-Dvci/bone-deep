/** Writes the method and privacy pages: node scripts/build_pages.ts */
import { readFileSync, writeFileSync } from "node:fs";

interface Line {
  body: number;
  external: number;
  basis: "studied" | "near" | "lever" | "estimate";
  source: string;
}
const model = JSON.parse(readFileSync("data/model.json", "utf8")) as {
  walking: Record<string, number>;
  loads: Record<string, Record<string, Line>>;
  sources: Record<string, { text: string; url: string }>;
};
const SITES = { spine: "Lower spine", hip: "Hips", shin: "Shins" } as const;
const NAME: Record<string, string> = {
  hack_squat: "Hack squat, belt squat",
  good_morning: "Romanian deadlift, good morning",
  olympic: "Olympic lifts",
  swing: "Kettlebell swing",
  row: "Bent-over row",
  row_supported: "Seated or supported row",
  press_standing: "Standing press",
  press_seated: "Seated press",
  carry: "Loaded carry",
  run: "Running",
  hop: "Rope jumping",
  jump: "Jumps",
  walk: "Walking",
  lunge: "Lunge, split squat",
  front_squat: "Front and goblet squat",
  calf_raise: "Standing calf raise",
  calf_seated: "Seated calf raise",
};
const title = (f: string) => NAME[f] ?? f.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());

const page = (name: string, description: string, body: string) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${name}, Bone Deep</title>
    <meta name="description" content="${description}" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="stylesheet" href="/page.css" />
  </head>
  <body>
    <header><a href="/">Bone Deep</a></header>
    <main>
${body}
    </main>
  </body>
</html>
`;

/** Done without weight, so the table gives them without weight. */
const FREE = new Set(["walk", "run", "hop", "jump", "stairs"]);
/** Force at body weight on the bar, next to walking. */
const cell = (family: string, site: string, line?: Line) =>
  line
    ? `<td><b>${((line.body + (FREE.has(family) ? 0 : line.external)) / (model.walking[site] ?? 1)).toFixed(1)}×</b> <a href="${model.sources[line.source]?.url ?? "#levers"}">${line.basis === "near" ? "nearest" : line.basis}</a></td>`
    : "<td>–</td>";
const rows = Object.entries(model.loads)
  .sort((a, b) => title(a[0]).localeCompare(title(b[0]), "en"))
  .map(
    ([f, l]) =>
      `        <tr><th scope="row">${title(f)}</th>${Object.keys(SITES)
        .map((s) => cell(f, s, l[s]))
        .join("")}</tr>`,
  )
  .join("\n");

writeFileSync(
  "public/method.html",
  page(
    "How it is scored",
    "How Bone Deep turns a set into the force on a bone, with the source of every number.",
    `      <h1>How hard did that set load your bones?</h1>
      <p>Each repetition puts a peak force on the lower spine, the hips and the shins. Bone Deep works out that force from your body weight and the weight on the bar, and
      sets it next to walking, because walking is what these bones meet all day. At 1×, a repetition does what a step does. Bone answers to loads
      <a href="https://pubmed.ncbi.nlm.nih.gov/9823445/">beyond its daily ones</a>. The study gives no number for that, so 2× is a line that Bone Deep draws, well clear of a step, and a set from there on is called strong. The page always shows the force itself next to it.</p>
      <p>Today's picture covers the last 28 days. Each bar of a month covers that month of the calendar, from the first day to the last, on one scale for the three bones.</p>
      <p id="walking">A walking step puts 1.75 body weights on the lower spine, 2.69 on the hips and 2.61 on the shins. For the spine, that is the middle of what
      <a href="https://pubmed.ncbi.nlm.nih.gov/6481513/">one study</a> found from slow to fast walking, 1.0 to 2.5. The figure for the hips is the mean of three studies with force sensors
      inside an artificial hip: <a href="https://pubmed.ncbi.nlm.nih.gov/11410170/">2.38</a>, <a href="https://pubmed.ncbi.nlm.nih.gov/24204977/">2.66</a> and
      <a href="https://pubmed.ncbi.nlm.nih.gov/35402408/">3.03</a>.</p>
      <p>Warm-up sets count too, because a bone feels the weight whatever the set is called. When several bones are quiet, the hips come first, then the spine, because a
      broken hip costs the most. Lifting seldom takes the shins to 2×, so they only come up for someone who used to run or jump.</p>
      <p>The figures for the shins come from the knee, where the shin bone begins: sensors inside an artificial knee for walking, stairs and lunges, and models of the knee for squats, leg presses and running. Arms, shoulders and
      wrists are left out, because no study gives the force of gym lifts there.</p>
      <p>The weight Bone Deep proposes is 95% of what your best recent set says you can lift five times, and never more than you have already lifted. When a lift is nearly heavy enough, within a quarter, the page gives the weight to work up to, and the routine starts at today's. When it is further off, a squat, a deadlift, a hip thrust or a leg press is something to build up over months, as long as the weight stays realistic for your body. A jump is proposed when nothing in your log
      comes near, in a workout that already loads that bone or on a day of its own. After six weeks without training, every weight starts again at 80%.</p>
      <p>An exercise that you made yourself is recognised by its name in English, French, Spanish, Portuguese, Italian or German, or else guessed from the muscle and equipment you gave it. The page marks a guess.</p>
      <p>Some lifts were measured directly. Seven people with force sensors inside an artificial hip used gym machines, and a leg press at their full body weight loaded the
      hip <a href="https://pubmed.ncbi.nlm.nih.gov/35402408/">14 to 25% less than walking</a> did.</p>
      <h2 id="levers">When no study covers the lift</h2>
      <p>Lean forward with a bar and its weight sits well in front of your spine, while the muscles that hold you up pull from about 6 cm behind it. They have to pull many
      times harder than the bar weighs, and the spine takes the sum. The same reasoning gives the force at the hip. This lever model finds the 3,200 N that
      <a href="https://pubmed.ncbi.nlm.nih.gov/21997449/">one study</a> found in a 16 kg kettlebell swing within 10%.</p>
      <p>At the hip, levers come out low. A detailed model of 29 elite powerlifters found <a href="https://pubmed.ncbi.nlm.nih.gov/40705768/">15.5 body weights</a> there, in squats at 90% of their best, and the lever model would
      need a bar of nearly five times body weight to get that far. So when a row, by levers, loads your hips more than a leg press that was measured, the real difference is more likely to be larger. The page never shows the opposite case, a measured
      force above a calculated one.</p>
      <h2 id="estimates">When it is an estimate</h2>
      <p>Three kinds of exercise have neither a study of that bone nor a lean to calculate. In running and jumping, the spine is taken to follow the force from the ground: about twice a walking step in a run, and three times in a
      landing. In calf raises, the calf pulls behind the ankle at about half the distance of the ball of the foot, so the shin carries a little over twice the load. With the back on a pad, the spine carries what rests on it. These
      lines say "estimate".</p>
      <p>A run counts as one from 7 km an hour, when Hevy has its distance and time. A treadmill without a distance counts as a walk. Sleds, HIIT and aerobics classes are left out, because nothing measured fits them.</p>
      <h2>Every number</h2>
      <p>Force of one repetition with your own body weight on the bar, or without weight for walking, running, stairs and jumps. "Nearest" means the closest
      activity studied, and a dash that there is no figure to go by.</p>
      <div class="wide"><table>
        <thead><tr><th scope="col">Exercise</th>${Object.values(SITES)
          .map((s) => `<th scope="col">${s}</th>`)
          .join("")}</tr></thead>
        <tbody>
${rows}
        </tbody>
      </table></div>`,
  ),
);

writeFileSync(
  "public/privacy.html",
  page(
    "Privacy",
    "What Bone Deep reads from Hevy, where it goes and how to remove it.",
    `      <h1>Your log goes from Hevy to your own browser</h1>
      <p>Bone Deep is an independent companion for Hevy, run by Marc Donovici in France. It is not made or endorsed by Hevy.</p>
      <h2>What it reads, and why</h2>
      <ul>
        <li><b>Workouts</b>, to work out the force of each set.</li>
        <li><b>Exercises you made yourself</b>, to recognise what they load.</li>
        <li><b>Routines</b>, only when you press "Put it in a new routine". Bone Deep then adds one new routine, after you have seen it and pressed Save. It never changes
        or deletes anything you already have.</li>
        <li><b>Your username and weight unit</b>, to show them.</li>
      </ul>
      <p>You type your body weight yourself. It stays on your device.</p>
      <h2>Where it is kept</h2>
      <p>The calculation runs in your browser, and your workouts are stored there so that the next visit is quick. The server signs you in and passes your requests to Hevy
      without storing them. Your sign-in is kept in an encrypted cookie that only this server can read, for 90 days after your last visit.</p>
      <p>There are no ads, no analytics and no artificial intelligence service. Nothing is shared with anyone, and no data from different people is ever combined. The site
      runs on Cloudflare.</p>
      <h2>How to remove it</h2>
      <p>Press Disconnect. That deletes the workouts and body weight from this browser, and the sign-in cookie. You can also end the access from Hevy, under Settings, in
      Apps and AI plugins.</p>
      <h2>Your rights</h2>
      <p>Bone Deep relies on your consent, which you give when you connect and take back when you disconnect. For a question or a request under the GDPR, write through
      <a href="https://github.com/Marc-Dvci">GitHub</a>. You can also complain to the <a href="https://www.cnil.fr/en">CNIL</a>.</p>`,
  ),
);
console.log("method.html, privacy.html");
