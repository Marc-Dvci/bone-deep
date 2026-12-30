/** Classifies Hevy's built-in exercises by ID, so that the app works in any language: node scripts/build_exercises.ts <catalogue.json>... */
import { readFileSync, writeFileSync } from "node:fs";
import { classify, type Exercise } from "../src/core/families.ts";

interface Template {
  id: string;
  title: string;
  equipment?: string;
  is_custom?: boolean;
}
const isTemplate = (x: object): x is Template => "id" in x && "title" in x;
function* templates(x: unknown): Generator<Template> {
  if (typeof x !== "object" || x === null) return;
  if (isTemplate(x)) yield x;
  else for (const v of Object.values(x)) yield* templates(v);
}

const all = new Map<string, Exercise>();
for (const file of process.argv.slice(2))
  for (const t of templates(JSON.parse(readFileSync(file, "utf8"))))
    if (!t.is_custom && !all.has(t.id)) all.set(t.id, classify(t.title, t.equipment));
const sorted = [...all].sort((a, b) => a[1].title.localeCompare(b[1].title, "en"));
writeFileSync(
  "data/exercises.json",
  `{\n${sorted.map(([id, e]) => `${JSON.stringify(id)}: ${JSON.stringify(e)}`).join(",\n")}\n}\n`,
);
const count = new Map<string, number>();
for (const [, e] of sorted) count.set(e.family, (count.get(e.family) ?? 0) + 1);
console.log(sorted.length, "exercises", Object.fromEntries([...count].sort()));
