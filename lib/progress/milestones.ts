import type { Goal, LifestyleCondition } from "@/shared/domain";

/** Share of starting weight lost that counts as a milestone, in percent. */
export const MILESTONE_PCTS = [5, 10, 15] as const;
export type MilestonePct = (typeof MILESTONE_PCTS)[number];

/**
 * The milestone a new trend weight crosses, or null. Uses the trend, not one
 * weigh-in, so a lucky morning doesn't trigger it; each shows once (`shown`),
 * even if the weight crosses back and forth. Weight loss goals only.
 */
export function milestoneReached(input: {
  goal: Goal | undefined;
  startKg: number;
  previousTrendKg: number;
  newTrendKg: number;
  shown: readonly number[];
}): MilestonePct | null {
  if (input.goal !== "lose" || input.startKg <= 0) return null;
  const lostPct = (kg: number) => ((input.startKg - kg) / input.startKg) * 100;
  const before = lostPct(input.previousTrendKg);
  const after = lostPct(input.newTrendKg);
  const crossed = MILESTONE_PCTS.filter((m) => before < m && after >= m && !input.shown.includes(m));
  return crossed.at(-1) ?? null;
}

/** One sentence on what this loss tends to mean, by condition; the first matching condition wins. */
const MILESTONE_SENTENCES: Record<LifestyleCondition | "none", string> = {
  pcos: "For PCOS, this is often when cycles start to settle and energy improves.",
  prediabetes: "For prediabetes, this much loss often brings blood sugar down noticeably.",
  hypothyroidism: "With thyroid treatment steady, this loss is real progress, even if it felt slow.",
  none: "This is when blood pressure and blood sugar often start to improve.",
};

export function milestoneSentence(conditions: readonly LifestyleCondition[] | undefined): string {
  const first = conditions?.find((c) => c in MILESTONE_SENTENCES);
  return MILESTONE_SENTENCES[first ?? "none"];
}

/** "You've lost 5% of your body weight" with "80.4 to 76.4 kg in 7 weeks." */
export function milestoneCopy(pct: MilestonePct, startKg: number, nowKg: number, weeks: number): { title: string; lead: string } {
  const span = weeks === 1 ? "1 week" : `${weeks} weeks`;
  return {
    title: `You've lost ${pct}% of your body weight`,
    lead: `${startKg.toFixed(1)} to ${nowKg.toFixed(1)} kg in ${span}.`,
  };
}
