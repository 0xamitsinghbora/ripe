import { readJson, writeJson } from "../../storage/mmkv";

/** Milestones (percent lost) already celebrated, so each shows once. */
export const MILESTONES_SHOWN_KEY = "milestones_shown";

export function getShownMilestones(): number[] {
  return readJson<number[]>(MILESTONES_SHOWN_KEY, []);
}

export function markMilestoneShown(pct: number): void {
  const shown = getShownMilestones();
  if (!shown.includes(pct)) writeJson(MILESTONES_SHOWN_KEY, [...shown, pct]);
}

export function resetMilestones(): void {
  writeJson(MILESTONES_SHOWN_KEY, []);
}
