/** The parts of onboarding, in order: one segment each in the progress bar. */
export const ONBOARDING_SECTIONS = ["About you", "Your week", "Training", "Goal"] as const;

const SECTION_OF_STEP: Record<string, number> = {
  sex: 0,
  motivation: 0,
  "event-date": 0,
  "birth-date": 0,
  "birth-month": 0,
  safety: 0,
  skin: 0,
  height: 0,
  weight: 0,
  waist: 0,
  "activity-level": 1,
  "daily-movement": 1,
  pushups: 2,
  injuries: 2,
  look: 3,
  goal: 3,
};

/** Which part a step belongs to; undefined for the welcome, the plan and what follows it. */
export function sectionForStep(key: string | null | undefined): { index: number; label: string } | undefined {
  if (!key || !Object.hasOwn(SECTION_OF_STEP, key)) return undefined;
  const index = SECTION_OF_STEP[key];
  return { index, label: ONBOARDING_SECTIONS[index] };
}
