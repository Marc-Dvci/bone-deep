/** The places in the skeleton that Bone Deep scores: those where the force of walking and of lifting has been measured. */
export const SITES = ["spine", "hip", "shin"] as const;
export type Site = (typeof SITES)[number];

/** One logged set, reduced to what a bone can feel. */
export interface LoadedSet {
  /** Exercise family, a key of the load table. */
  family: string;
  /** Weight the lifter moved, in kilograms, as the load table expects it (both hands added up). */
  weightKg: number;
  /** Loading cycles on one limb. */
  reps: number;
}

export interface Session {
  id: string;
  /** Start of the workout, in milliseconds since 1970. */
  start: number;
  sets: LoadedSet[];
}

/** Peak force on a site, in body weights: `body + external × weight / body weight`. */
export interface LoadLine {
  /** Share that comes from moving the body itself, in body weights. */
  body: number;
  /** Body weights of force added by one body weight of external load. */
  external: number;
}

export type LoadTable = Record<string, Partial<Record<Site, LoadLine>>>;

export interface ScoreModel {
  loads: LoadTable;
  /** Peak force of a walking step at each site, in body weights. */
  walking: Record<Site, number>;
}
