import data from "../../data/model.json";
import type { LoadTable, ScoreModel, Site } from "./types";

/** The committed load table (data/model.json), with the source of every line. */
export const model: ScoreModel = { walking: data.walking as Record<Site, number>, loads: data.loads as LoadTable };
export const sources = data.sources as Record<string, { text: string; url: string }>;
/** How the force of a family at a site is known, and from where. */
export type Basis = "studied" | "near" | "lever" | "estimate";
export function sourceOf(family: string, site: Site): { basis: Basis; text: string; url: string } | undefined {
  const line = (data.loads as Record<string, Partial<Record<Site, { source: string; basis: string }>>>)[family]?.[site];
  const source = line && sources[line.source];
  return source && { basis: line.basis as Basis, ...source };
}
