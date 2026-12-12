/**
 * The plan test matrices from .scratch/deterministic-plans/spec.md §D6: every
 * cuisine, diet, goal, meal count, budget and calorie level for meals, and
 * every day count, level, style and equipment set for workouts. Shared by the
 * engine tests and scripts/planReport.ts.
 */
import type { MealPlanRequest, WorkoutPlanRequest } from "../../shared/api";
import type { ProfileData } from "../../shared/domain";
import type { DietaryPreference } from "../../shared/plans";
import type { Equipment } from "../../shared/planning/exerciseLibrary";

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
        for (const mealsPerDay of [3, 4, 5])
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
                // One day per case: the week has its own matrix (weekMatrix).
                days: 1,
              });
            }
  // Indian 2-meal (Ramzan sehri/iftar) across diets, goals, budgets and calories.
  for (const dietaryPreference of DIETS)
    for (const goal of GOALS)
      for (const monthlyBudget of BUDGETS)
        for (const targetCalories of CALORIES) {
          cases.push({
            locale: { countryCode: "IN", currencySymbol: "₹", isIndianRegion: true },
            dietaryPreference,
            culinaryPreference: "indian",
            allergies: [],
            monthlyBudget,
            mealsPerDay: 2,
            targetCalories,
            profile: { goal } as ProfileData,
            days: 1,
          });
        }
  // Indian vrat fasting days (everyday diets fold to vegetarian; vegan/jain keep their diet and lack vrat mains).
  for (const goal of GOALS)
    for (const mealsPerDay of [2, 3, 4, 5])
      for (const monthlyBudget of BUDGETS)
        for (const targetCalories of [1400, 2200]) {
          cases.push({
            locale: { countryCode: "IN", currencySymbol: "₹", isIndianRegion: true },
            dietaryPreference: "vegetarian",
            culinaryPreference: "indian",
            allergies: [],
            monthlyBudget,
            mealsPerDay,
            targetCalories,
            fast: "vrat",
            profile: { goal } as ProfileData,
            days: 1,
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

/**
 * Week plans (ISS-065, ISS-070, ISS-071, ISS-072): Indian diets, goals and
 * calorie levels, with and without a cooking-time limit, a mess lunch, and
 * meat on some days only. Kitchens have the default fridge, so weekday
 * lunches can be last night's dinner.
 */
export function weekMatrix(): { label: string; request: MealPlanRequest }[] {
  const cases: { label: string; request: MealPlanRequest }[] = [];
  const times = { none: undefined, quick: { weekday: 15, weekend: 45 }, normal: { weekday: 30, weekend: 60 } } as const;
  const cooks = { self: undefined, mess: { lunch: "mess" as const } } as const;
  for (const dietaryPreference of ["vegetarian", "eggetarian", "none", "vegan", "jain"] as DietaryPreference[])
    for (const goal of GOALS)
      for (const targetCalories of [1600, 2200, 2800])
        for (const [timeKey, cookingMinutes] of Object.entries(times))
          for (const [cookKey, mealCooks] of Object.entries(cooks)) {
            const meatDays = dietaryPreference === "none" || dietaryPreference === "eggetarian" ? [0, 3, 5] : undefined;
            cases.push({
              label: `${dietaryPreference} ${goal} ${targetCalories} time:${timeKey} lunch:${cookKey}`,
              request: {
                locale: { countryCode: "IN", currencySymbol: "₹", isIndianRegion: true },
                dietaryPreference,
                culinaryPreference: "indian",
                allergies: [],
                monthlyBudget: "moderate",
                mealsPerDay: targetCalories >= 2800 ? 5 : targetCalories >= 2200 ? 4 : 3,
                targetCalories,
                profile: {
                  goal,
                  leftovers: true,
                  ...(cookingMinutes ? { cookingMinutes } : {}),
                  ...(mealCooks ? { mealCooks } : {}),
                  ...(meatDays ? { meatDays } : {}),
                } as ProfileData,
              },
            });
          }
  return cases;
}
