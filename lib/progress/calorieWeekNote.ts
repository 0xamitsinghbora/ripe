import { formatInteger } from "@/shared/math";

/** One day of the last seven, today last. `value` null: nothing logged. */
export type CalorieDay = { name: string; value: number | null };

const kcal = (value: number) => formatInteger(value);

/**
 * One sentence about the last seven days against the target. Today is still
 * going, so it isn't judged; days without food logged aren't either.
 */
export function calorieWeekNote(days: readonly CalorieDay[], target: number): string {
  const past = days.slice(0, -1);
  const logged = past.flatMap((day) => (day.value === null ? [] : [{ name: day.name, value: day.value }]));
  if (logged.length === 0) return "Log a full day to see how your week compares.";
  if (target <= 0) return "Every day you log makes this clearer.";

  const last3 = past.slice(-3);
  if (last3.length === 3 && last3.every((day) => day.value !== null && day.value < target * 0.85)) {
    return `Under target 3 days running. Try to eat closer to ${kcal(target)}.`;
  }

  const gap = logged.reduce((sum, day) => sum + day.value, 0) / logged.length - target;
  if (gap > target * 0.08) return `About ${kcal(gap)} a day over target. Planned meals make it easier to stay close.`;
  if (gap < -target * 0.08) return `About ${kcal(-gap)} a day under target. Eating a little more keeps this going.`;

  const top = logged.reduce((a, b) => (b.value > a.value ? b : a));
  if (top.value > target * 1.1) return `${top.name} was ${kcal(top.value - target)} over. The week is still on track.`;
  return "Right on target this week.";
}
