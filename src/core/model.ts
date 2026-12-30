import data from "../../data/model.json";
import type { Programme } from "./reading";
import type { LoadTable, ScoreModel, Site } from "./types";

/** The committed load table (data/model.json), with the source of every line. */
export const model: ScoreModel = { walking: data.walking as Record<Site, number>, loads: data.loads as LoadTable };
export const trial: Programme = data.trial;
export const sources = data.sources as Record<string, { text: string; url: string }>;
/** Where the load of a family at a site comes from. */
export const sourceOf = (family: string, site: Site): { text: string; url: string } | undefined => {
  const key = (data.loads as Record<string, Partial<Record<Site, { source?: string }>>>)[family]?.[site]?.source;
  return key ? sources[key] : undefined;
};
