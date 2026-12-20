import type { DietPlanMeal } from "@/shared/plans";

const EXAMPLES: Record<NonNullable<DietPlanMeal["mealType"]>, string> = {
  breakfast: "Masala dosa",
  lunch: "Rajma chawal",
  dinner: "Paneer butter masala",
  snack: "Bhel puri",
};

/** A dish to show in the empty field, so the user sees what to type for this meal. */
export function dishExample(mealType: DietPlanMeal["mealType"]): string {
  return mealType ? EXAMPLES[mealType] : "Butter chicken";
}

/** "120 kcal more than the breakfast in your plan." Nothing when it's within 25 kcal or there is no planned meal. */
export function plannedDifference(calories: number, planned: number | undefined, slot: string | undefined): string | undefined {
  if (planned === undefined || slot === undefined || planned <= 0) return undefined;
  const diff = Math.round((calories - planned) / 10) * 10;
  const meal = slot.toLowerCase();
  if (Math.abs(diff) < 25) return `About the same as the ${meal} in your plan.`;
  return `${Math.abs(diff)} kcal ${diff > 0 ? "more" : "less"} than the ${meal} in your plan.`;
}
