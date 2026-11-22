import type {
  MacroNutrients,
  Nutrients,
  ProfileData,
} from "../db/types";

export type ServerFoodResult = {
  name: string;
  macroNutrientsPer100g: MacroNutrients;
  nutrients: Nutrients;
  confidence: number;
};

export type NutrientData = {
  name: string;
  macroNutrientsPer100g: MacroNutrients;
  nutrients: Nutrients;
};

export type DietPlanRequest = {
  profile: ProfileData;
  targetCalories: number;
  mealsPerDay: number;
  dietaryPreference?:
    | "none"
    | "vegetarian"
    | "veg"
    | "vegan"
    | "eggetarian"
    | "jain"
    | "pescatarian"
    | "halal"
    | "kosher";
  culinaryPreference?: string;
  allergies?: string[];
  monthlyBudget?: string;
  currencySymbol?: string;
  isIndianRegion?: boolean;
  targetMacros?: MacroNutrients;
  goal?: "lose" | "maintain" | "gain";
  excludedFoods?: string[];
  preferredFoods?: string[];
};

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
  dietaryPreference?:
    | "none"
    | "vegetarian"
    | "veg"
    | "vegan"
    | "eggetarian"
    | "jain"
    | "pescatarian"
    | "halal"
    | "kosher";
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

export type WorkoutPlanRequest = {
  fitnessLevel: "beginner" | "intermediate" | "advanced";
  goal: "strength" | "hypertrophy" | "endurance" | "fat_loss" | "general";
  daysPerWeek: number;
  availableEquipment: string[];
  sessionDurationMinutes?: number;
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

export type HealthContext = {
  profile: ProfileData;
  recentCalories?: number[];
  recentWorkouts?: number;
  sleepHours?: number;
  waterIntakeMl?: number;
};

export type HealthRecommendation = {
  category: "nutrition" | "exercise" | "recovery" | "hydration" | "general";
  title: string;
  body: string;
  priority: "low" | "medium" | "high";
};
