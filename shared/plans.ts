import type { MacroNutrients } from "./domain";
import type { AminoAcidScore, NutrientTargets, PlanNutrients } from "./plans/nutrients";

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

/** What a food tastes of. A good meal mixes a few, and cuts rich food with something sour or fresh. */
export type Flavor = "sweet" | "sour" | "salty" | "bitter" | "umami" | "spicy" | "nutty" | "fresh";

/** How a food eats. A good meal has contrast: something crisp beside something soft. */
export type Texture = "crispy" | "crunchy" | "creamy" | "soft" | "chewy" | "tender" | "juicy" | "crumbly" | "liquid";

/** Live cultures (yogurt, kimchi) or fibre that feeds them (legumes, oats). */
export type GutBenefit = "probiotic" | "prebiotic";

/** Nutrients a food is a good source of in a normal serving (roughly 15% or more of the daily value). */
export type Micronutrient =
  | "iron"
  | "calcium"
  | "potassium"
  | "magnesium"
  | "zinc"
  | "iodine"
  | "folate"
  | "b12"
  | "vitA"
  | "vitC"
  | "vitD"
  | "vitE"
  | "vitK"
  | "omega3";

/** A day's nutrition beyond macros, on plans from the rules engine. */
export type PlanNutrition = {
  /** Grams of fibre, and the day's target (14 g per 1000 kcal). */
  fiber: number;
  fiberTarget: number;
  /** The most fibre the day may have (twice the target); absent on older plans. */
  fiberMax?: number;
  /** Foods with live cultures, and foods with prebiotic fibre. */
  probiotics: string[];
  prebiotics: string[];
  /**
   * Micronutrients the day's foods reach the daily target for. Older plans
   * listed those at least one food was a good source of.
   */
  richIn: Micronutrient[];
  /** kcal per gram of food: under 1.5 eats big and fills you up, over 2.5 packs energy in. */
  energyDensity: number;
  /**
   * Grams of salt the day's cooking can use and keep sodium under 2000 mg (the
   * foods' own sodium is in `nutrients`); absent on older plans.
   */
  saltGrams?: number;
  /** Day totals of sugars, fatty acids, essential amino acids, vitamins, minerals, sodium, caffeine and water (units in `PLAN_NUTRIENTS`); absent on older plans. */
  nutrients?: PlanNutrients;
  /** The targets those totals are measured against (ICMR-NIN 2020, WHO/FAO). */
  nutrientTargets?: NutrientTargets;
  /** How complete the day's protein is against the WHO adult amino acid pattern (1 = complete). */
  aminoAcidScore?: AminoAcidScore;
};

/** Aisle a food is bought from, for the shopping list. */
export type FoodAisle = "protein" | "dairy" | "grain" | "veg" | "fruit" | "fat" | "other";

export type DietPlanMealFood = {
  name: string;
  grams: number;
  macros: MacroNutrients;
  calories?: number;
  /** Absent on plans made before the shopping list; guessed from the name then. */
  aisle?: FoodAisle;
  /** Grams of fibre; absent on model-made and older plans. */
  fiber?: number;
};

export type DietPlanMeal = {
  id?: string;
  name: string;
  mealType?: "breakfast" | "lunch" | "dinner" | "snack";
  foods: DietPlanMealFood[];
  totalCalories: number;
  totalMacros?: MacroNutrients;
  estimatedCost?: string;
  /** Grams of fibre, and the meal's flavors and textures; rules-engine plans only. */
  fiber?: number;
  flavors?: Flavor[];
  textures?: Texture[];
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
  /** Fibre, gut health, micronutrients and food volume of the day; rules-engine plans only. */
  nutrition?: PlanNutrition;
  /** How the plan was made; absent on model-made and older plans. */
  generator?: { engine: "rules"; version: number; variant: number };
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
