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

/** Aisle a food is bought from, for the shopping list. */
export type FoodAisle = "protein" | "dairy" | "grain" | "veg" | "fruit" | "fat" | "other";

export type DietPlanMealFood = {
  name: string;
  grams: number;
  macros: MacroNutrients;
  calories?: number;
  /** Absent on plans made before the shopping list; guessed from the name then. */
  aisle?: FoodAisle;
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
  /**
   * Days of the week meat, fish and eggs are eaten (0 = Sunday). Unset means
   * every day. On the other days `vegDay` is served instead of `meals`.
   */
  meatDays?: number[];
  /** The vegetarian day, when `meatDays` leaves some days out. */
  vegDay?: {
    meals: DietPlanMeal[];
    totalCalories: number;
    totalMacros: MacroNutrients;
  };
};

/** What happened to one planned meal on one day. */
export type PlanMealStatus = {
  status: "eaten" | "skipped";
  /** The meal it was logged as, when eaten. */
  mealId?: string;
  at: number;
};

/** One day's planned meals that were eaten or skipped, by plan meal id. */
export type PlanDayLog = Partial<Record<string, PlanMealStatus>>;

export type WorkoutExercise = {
  name: string;
  sets: number;
  reps: string;
  restSeconds: number;
  notes?: string;
  /** Id in the app's exercise catalog, when the exercise has one. */
  exerciseId?: string;
};

export type WorkoutDay = {
  name: string;
  focus: string;
  exercises: WorkoutExercise[];
};

export type WorkoutPlan = {
  days: WorkoutDay[];
  notes?: string;
  /** How the plan was made; absent on model-made and older plans. */
  generator?: { engine: "rules"; version: number; variant: number };
};
