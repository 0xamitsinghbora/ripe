import { DAY_MS } from "@/shared/math";
import type { Goal, LifestyleCondition } from "@/shared/domain";
import { trendWeightAt } from "./trendWeight";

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

/**
 * The milestone the newest weigh-in crossed, or null. Only for one from the
 * last day: an old weigh-in synced in later isn't a moment.
 */
export function newMilestone(input: {
  goal: Goal | undefined;
  weighIns: readonly { at: number; kg: number }[];
  shown: readonly number[];
  now: number;
  phaseStartedAt?: number;
  isWaterDay?: (at: number) => boolean;
}): MilestonePct | null {
  const usable = input.weighIns
    .filter((w) => (input.phaseStartedAt === undefined || w.at >= input.phaseStartedAt) && !input.isWaterDay?.(w.at))
    .sort((a, b) => a.at - b.at);
  const last = usable.at(-1);
  const before = usable.at(-2);
  const first = usable.at(0);
  if (!last || !before || !first || input.now - last.at > DAY_MS) return null;
  const startKg = trendWeightAt(usable, Math.min(before.at, first.at + 6 * DAY_MS)) ?? first.kg;
  return milestoneReached({
    goal: input.goal,
    startKg,
    previousTrendKg: trendWeightAt(usable, before.at) ?? before.kg,
    newTrendKg: trendWeightAt(usable, last.at) ?? last.kg,
    shown: input.shown,
  });
}

/** Which stop this is of those before the goal, the goal counted last: "1 of 4". */
export function milestonePlace(pct: number, startKg: number, goalKg: number | undefined): { number: number; total: number } {
  const goalPct = goalKg === undefined ? Infinity : ((startKg - goalKg) / startKg) * 100;
  const stops = MILESTONE_PCTS.filter((m) => m < goalPct || m <= pct);
  return { number: stops.filter((m) => m <= pct).length, total: stops.length + 1 };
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

/** "You've lost 5% of your body weight" with "80.4 to 76.4 kg in 7 weeks." Weights are in `unit`. */
export function milestoneCopy(
  pct: MilestonePct,
  startKg: number,
  nowKg: number,
  weeks: number,
  unit: "kg" | "lbs" = "kg",
): { title: string; lead: string } {
  const span = weeks === 1 ? "1 week" : `${weeks} weeks`;
  return {
    title: `You've lost ${pct}% of your body weight`,
    lead: `${startKg.toFixed(1)} to ${nowKg.toFixed(1)} ${unit} in ${span}.`,
  };
}

/** The message to send. Without `numbers` it says nothing about weight. */
export function milestoneShareText(numbers?: { title: string; lead: string }): string {
  if (!numbers) return "I just passed a milestone I'm proud of, one meal at a time, with Ripe.";
  return `${numbers.title.replace(/^You've/, "I've").replace(" your ", " my ")}: ${numbers.lead.replace(/\.$/, "")}, one meal at a time, with Ripe.`;
}
