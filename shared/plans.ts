import type { MacroNutrients } from "./domain";

/** Generated meal and workout plans, as stored on the profile and synced. */

export type DietaryPreference =
  | "none"
  | "vegetarian"
  | "veg"
  | "vegan"
  | "eggetarian"
  | "jain"
  | "pescatarian"
  | "halal"
  | "kosher";

export type CulinaryPreference =
  | "auto"
  | "east_asian"
  | "mediterranean"
  | "latin_american"
  | "middle_eastern"
  | "indian"
  | "global";

export type DietPlanMealFood = {
  name: string;
  grams: number;
  macros: MacroNutrients;
  calories?: number;
};

export type DietPlanMeal = {
  id?: string;
  name: string;
  mealType?: "breakfast" | "lunch" | "dinner" | "snack";
  foods: DietPlanMealFood[];
  totalCalories: number;
  totalMacros?: MacroNutrients;
  estimatedCost?: string;
};

export type DietPlan = {
  id?: string;
  createdAt?: number;
  dietaryPreference?: DietaryPreference;
  culinaryPreference?: string;
  allergies?: string[];
  monthlyBudget?: string;
  meals: DietPlanMeal[];
  totalCalories: number;
  totalMacros: MacroNutrients;
  notes?: string;
  goal?: "lose" | "maintain" | "gain";
  targetMacros?: MacroNutrients;
  budgetAnalysis?: {
    estimatedMonthlyTotal?: string;
    budgetTier?: string;
    costSavingTips?: string[];
  };
};

export type WorkoutExercise = {
  name: string;
  sets: number;
  reps: string;
  restSeconds: number;
  notes?: string;
};

export type WorkoutDay = {
  name: string;
  focus: string;
  exercises: WorkoutExercise[];
};

export type WorkoutPlan = {
  days: WorkoutDay[];
  notes?: string;
};
