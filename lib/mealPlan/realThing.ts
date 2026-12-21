import {
  spreadExtraCalories,
  type DayAdjustment,
  type PlanPause,
} from "@/shared/nutrition/dayTargets";

export type RealThingOffer = {
  /** Calories above what the plan had for this meal. */
  extra: number;
  /** Trims for the next days; save them with addDayAdjustments when the user picks it. */
  trims: DayAdjustment[];
  /** One sentence for the craving card: "We'll trim tomorrow by 150." */
  note: string;
};

/**
 * What choosing the real dish over the lighter one costs, and how the next
 * days absorb it. Small extras need nothing; bigger ones become small trims
 * (see spreadExtraCalories), never a punishment day.
 */
export function realThingOffer(input: {
  id: string;
  usualCalories: number;
  /** Calories the plan had for the meal the craving replaces. */
  plannedCalories: number;
  day: number;
  base: number;
  floor: number;
  existing?: readonly DayAdjustment[];
  pause?: PlanPause;
  weekendBanking?: boolean;
}): RealThingOffer {
  const extra = Math.max(0, Math.round(input.usualCalories - input.plannedCalories));
  // Under 100 kcal is noise in a day's eating: no trims, no fuss.
  if (extra < 100) return { extra, trims: [], note: "It fits your day as it is." };

  const trims = spreadExtraCalories({
    id: input.id,
    extraKcal: extra,
    day: input.day,
    base: input.base,
    floor: input.floor,
    existing: input.existing,
    pause: input.pause,
    weekendBanking: input.weekendBanking,
  });
  if (trims.length === 0) return { extra, trims, note: "Enjoy it. We won't cut your next days." };
  if (trims.length === 1) return { extra, trims, note: `We'll trim tomorrow by ${-trims[0].kcal}.` };
  const total = -trims.reduce((s, t) => s + t.kcal, 0);
  const each = Math.round(total / trims.length / 10) * 10;
  return { extra, trims, note: `We'll trim the next ${trims.length} days by about ${each} each.` };
}
