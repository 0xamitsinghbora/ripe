import { monthLabel } from "@/lib/profile/profileSummary";
import { formatWeight } from "@/lib/units/localization";
import type { Profile } from "@/shared/domain";
import { getArrival } from "@/shared/nutrition/planTime";
import { formatInteger } from "@/shared/math";

export type GoalChange = {
  label: string;
  /** Left out when there was nothing to compare, or nothing changed. */
  from?: string;
  to: string;
};

/** Goal weights closer than this are the same goal, kg. */
const SAME_KG = 0.5;

const goalKgOf = (profile: Profile) => {
  const { data } = profile;
  if (!data || data.goalReachedAt !== undefined || data.goal === "maintain") return undefined;
  return data.phases?.at(-1)?.targetWeight ?? data.targetWeight;
};

/** What a new plan changes, as rows: calories, protein, and the goal with its month. */
export function goalChanges(before: Profile, after: Profile, now: number): GoalChange[] {
  const system = after.data?.measurementSystem;
  const row = (label: string, from: string | undefined, to: string): GoalChange =>
    from === undefined || from === to ? { label, to } : { label, from, to };
  const kcal = (n: number) => formatInteger(n);
  const grams = (n: number) => `${Math.round(n)} g`;

  const rows = [
    row("Daily calories", kcal(before.targets.calories), kcal(after.targets.calories)),
    row("Protein", grams(before.targets.protein), grams(after.targets.protein)),
  ];
  const goalKg = goalKgOf(after);
  if (goalKg === undefined) return [...rows, { label: "Your weight", to: "Stays about the same" }];

  const oldKg = goalKgOf(before);
  const isSameGoal = oldKg !== undefined && Math.abs(oldKg - goalKg) < SAME_KG;
  const month = (profile: Profile) => {
    const arrival = profile.data && getArrival(profile.data);
    return arrival === undefined || arrival <= now ? undefined : monthLabel(arrival, now);
  };
  const to = month(after);
  return [
    ...rows,
    ...(isSameGoal || oldKg === undefined
      ? []
      : [row("Goal weight", formatWeight(oldKg, system), formatWeight(goalKg, system))]),
    ...(to ? [row(`Reach ${formatWeight(goalKg, system)}`, isSameGoal ? month(before) : undefined, to)] : []),
  ];
}
