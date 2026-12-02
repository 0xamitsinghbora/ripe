/**
 * The plan test matrices from .scratch/deterministic-plans/spec.md §D6: every
 * cuisine, diet, goal, meal count, budget and calorie level for meals, and
 * every day count, level, style and equipment set for workouts. Shared by the
 * engine tests and scripts/planReport.ts.
 */
import type { MealPlanRequest, WorkoutPlanRequest } from "../../shared/api";
import type { ProfileData } from "../../shared/domain";
import type { DietaryPreference } from "../../shared/plans";
import type { Equipment } from "../src/plans/engine/exerciseLibrary";

export const CUISINES = ["east_asian", "mediterranean", "latin_american", "middle_eastern", "indian", "global"] as const;
export const DIETS: DietaryPreference[] = ["none", "vegetarian", "veg", "vegan", "eggetarian", "jain", "pescatarian", "halal", "kosher"];
export const GOALS = ["lose", "maintain", "gain"] as const;
export const BUDGETS = ["budget", "moderate", "premium"] as const;
export const CALORIES = [1400, 2200, 3200] as const;

export function mealMatrix(): MealPlanRequest[] {
  const cases: MealPlanRequest[] = [];
  for (const culinaryPreference of CUISINES)
    for (const dietaryPreference of DIETS)
      for (const goal of GOALS)
        for (const mealsPerDay of [3, 4])
          for (const monthlyBudget of BUDGETS)
            for (const targetCalories of CALORIES) {
              const indian = culinaryPreference === "indian";
              cases.push({
                locale: indian
                  ? { countryCode: "IN", currencySymbol: "₹", isIndianRegion: true }
                  : { countryCode: "US", currencySymbol: "$", isIndianRegion: false },
                dietaryPreference,
                culinaryPreference,
                allergies: [],
                monthlyBudget,
                mealsPerDay,
                targetCalories,
                profile: { goal } as ProfileData,
              });
            }
  return cases;
}

const EQUIPMENT_SETS: Record<string, Equipment[]> = {
  gym: ["barbell", "dumbbell", "machine", "cable", "bodyweight"],
  dumbbells: ["dumbbell", "bodyweight"],
  bodyweight: ["bodyweight"],
};

export function workoutMatrix(): { label: string; request: WorkoutPlanRequest }[] {
  const cases: { label: string; request: WorkoutPlanRequest }[] = [];
  const styles: Pick<WorkoutPlanRequest, "focus" | "goal">[] = [
    { focus: "strength" },
    { focus: "hypertrophy" },
    { focus: "fitness" },
    { goal: "fat_loss" },
  ];
  for (let daysPerWeek = 1; daysPerWeek <= 7; daysPerWeek++)
    for (const fitnessLevel of ["beginner", "intermediate", "advanced"] as const)
      for (const style of styles)
        for (const [kit, equipment] of Object.entries(EQUIPMENT_SETS))
          cases.push({
            label: `${daysPerWeek}d ${fitnessLevel} ${style.focus ?? style.goal} ${kit}`,
            request: { daysPerWeek, fitnessLevel, ...style, equipment },
          });
  return cases;
}
