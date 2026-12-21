import { getAllergyOptions } from "@/components/mealPlan/planOptions";
import type { MealPattern } from "@/lib/mealPlan/planSetup";
import type { DietaryPreference } from "@/shared/plans";

export const PATTERN_LABELS: Record<MealPattern, string> = {
  "3": "3 meals",
  "4": "3 meals and a snack",
  "5": "5 small meals",
  fasting: "Ramzan fasting",
};

/** Diets as short as the segments need. */
export const DIET_SEGMENTS: { key: DietaryPreference; label: string }[] = [
  { key: "vegetarian", label: "Veg" },
  { key: "eggetarian", label: "Egg" },
  { key: "none", label: "Non-veg" },
  { key: "vegan", label: "Vegan" },
  { key: "jain", label: "Jain" },
];

/** "Lactose / dairy" for "lactose", "Sesame" for a typed "sesame". */
export function allergyLabel(name: string): string {
  return getAllergyOptions().find((option) => option.name === name)?.label ?? capitalised(name);
}

export function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
