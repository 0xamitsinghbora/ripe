import type { MealSwapPreference } from "@/shared/api";
import type { PantryStaple } from "@/shared/domain";
import type { DietPlanMeal } from "@/shared/plans";
import { foodMatchesPantry } from "@/shared/plans/pantry";

type Reason = { key: "time" | "protein" | "cost" | "pantry"; text: string };

/** The number in a formatted cost ("₹ 1,240", "$3.50"); undefined when it has none. */
export function costValue(cost: string | undefined): number | undefined {
  if (!cost) return undefined;
  const match = /\d[\d,]*(?:\.\d+)?/.exec(cost);
  if (!match) return undefined;
  const value = Number(match[0].replace(/,/g, ""));
  return Number.isFinite(value) ? value : undefined;
}

const ORDER: Record<MealSwapPreference | "none", Reason["key"][]> = {
  none: ["time", "pantry", "protein", "cost"],
  quicker: ["time", "pantry", "protein", "cost"],
  no_cook: ["time", "pantry", "protein", "cost"],
  cheaper: ["cost", "pantry", "time", "protein"],
  more_protein: ["protein", "time", "pantry", "cost"],
};

/**
 * Why a swap is offered, in at most two short parts for the swap sheet:
 * "15 min · Uses what you have", "+8 g protein · 30 min", "Cheaper · 20 min".
 * The chip the user picked decides what comes first.
 */
export function swapReason(
  alternative: DietPlanMeal,
  original: DietPlanMeal,
  options: { preference?: MealSwapPreference; pantry?: readonly PantryStaple[] } = {},
): string {
  const reasons: Reason[] = [];

  const minutes = alternative.minutes?.active;
  if (minutes !== undefined && minutes > 0) reasons.push({ key: "time", text: `${minutes} min` });

  const proteinGain = (alternative.totalMacros?.protein ?? 0) - (original.totalMacros?.protein ?? 0);
  if (alternative.totalMacros && original.totalMacros && proteinGain >= 3) {
    reasons.push({ key: "protein", text: `+${Math.round(proteinGain)} g protein` });
  }

  const altCost = costValue(alternative.estimatedCost);
  const origCost = costValue(original.estimatedCost);
  if (altCost !== undefined && origCost !== undefined && origCost > 0 && altCost <= origCost * 0.9) {
    reasons.push({ key: "cost", text: "Cheaper" });
  }

  if (options.pantry?.length) {
    const staples = new Set(options.pantry);
    if (alternative.foods.some((f) => foodMatchesPantry(f.name, staples))) {
      reasons.push({ key: "pantry", text: "Uses what you have" });
    }
  }

  const order = ORDER[options.preference ?? "none"];
  return reasons
    .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
    .slice(0, 2)
    .map((r) => r.text)
    .join(" · ");
}
