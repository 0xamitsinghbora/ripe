import { readJson, writeJson } from "../../storage/mmkv";

/** What has been shown or answered already, so each moment comes once. */
export const MOMENTS_KEY = "moments_seen";

/** "Eat 100 kcal less" picked on a plateau. */
export type PlateauTrim = { at: number; from: number; to: number };

export type MomentsSeen = {
  /** The last logged day (local midnight) of the break already welcomed back from. */
  cameBackFrom?: number;
  /** `goalReachedAt` of the goal already celebrated. */
  goalReachedAt?: number;
  plateauTrim?: PlateauTrim;
};

export const NO_MOMENTS: MomentsSeen = {};

export function getMomentsSeen(): MomentsSeen {
  return readJson<MomentsSeen>(MOMENTS_KEY, NO_MOMENTS);
}

export function markMoment(patch: Partial<MomentsSeen>): void {
  writeJson(MOMENTS_KEY, { ...getMomentsSeen(), ...patch });
}

export function resetMoments(): void {
  writeJson(MOMENTS_KEY, NO_MOMENTS);
}
