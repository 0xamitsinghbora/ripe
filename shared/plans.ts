import type { Goal, MacroNutrients, MealCook } from "./domain";
import type { AdaptationWeek } from "./plans/adaptation";
import type { AminoAcidScore, NutrientTargets, PlanNutrients } from "./plans/nutrients";

/** Generated meal and workout plans, as stored on the profile. */

export const DIETARY_PREFERENCES = [
  "none",
  "vegetarian",
  "vegan",
  "eggetarian",
  "jain",
] as const;

export type DietaryPreference = (typeof DIETARY_PREFERENCES)[number];

export const CULINARY_PREFERENCES = ["auto", "indian"] as const;

export type CulinaryPreference = (typeof CULINARY_PREFERENCES)[number];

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
  /** Grams of fibre, and the day's target (14 g per 1000 kcal, ramped in Weeks 1–3). */
  fiber: number;
  fiberTarget: number;
  /** The most fibre the day may have (up to twice the target). */
  fiberMax?: number;
  /** Prebiotic (inulin + FOS + GOS) target for this plan week. */
  prebioticTarget?: number;
  /** Foods with live cultures, and foods with prebiotic fibre. */
  probiotics: string[];
  prebiotics: string[];
  /** Micronutrients the day's foods reach the daily target for. */
  richIn: Micronutrient[];
  /** kcal per gram of food: under 1.5 eats big and fills you up, over 2.5 packs energy in. */
  energyDensity: number;
  /**
   * Grams of salt the day's cooking can use and keep sodium under 2000 mg (the
   * foods' own sodium is in `nutrients`).
   */
  saltGrams?: number;
  /** Day totals of sugars, fatty acids, essential amino acids, vitamins, minerals, sodium, caffeine and water (units in `PLAN_NUTRIENTS`). */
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
  /** Aisle for the shopping list; inferred from the name when absent. */
  aisle?: FoodAisle;
  /** Grams of fibre; rules-engine plans only. */
  fiber?: number;
  /** Cooked the evening before and kept in the fridge: reheat, don't cook. */
  leftover?: true;
  /** Taken along to a mess, canteen or tiffin meal: a protein the meal there lacks. */
  carry?: true;
};

export type DietPlanMeal = {
  id?: string;
  name: string;
  mealType?: "breakfast" | "lunch" | "dinner" | "snack";
  /** Two or three meals in Ramzan: Sehri, Iftar, and optional Post-Taraweeh Snack. */
  slot?: "sehri" | "iftar" | "post_taraweeh";
  foods: DietPlanMealFood[];
  totalCalories: number;
  totalMacros?: MacroNutrients;
  estimatedCost?: string;
  /** Grams of fibre, and the meal's flavors and textures; rules-engine plans only. */
  fiber?: number;
  flavors?: Flavor[];
  textures?: Texture[];
  /** Who makes it, when it isn't the user. */
  cook?: Exclude<MealCook, "self">;
  /** Minutes to make it, hands-on and from start to eating; absent when someone else makes it. */
  minutes?: { active: number; total: number };
  /** Cook this much more of a food now, for tomorrow's lunch. */
  cookExtra?: { name: string; grams: number }[];
  /** High-volume, high-protein 4 PM anti-craving afternoon snack slot. */
  antiCraving?: boolean;
  /** Rotating Layer 1 Flavor-First finisher note (flavor maker + crunch topper). */
  flavorFinish?: string;
  /** Swap category label for 1-tap swaps. */
  swapCategory?: "same_groceries" | "different_cuisine" | "lazy_backup";
};

/** One day of a plan's meals with its totals. */
export type PlanDayMeals = {
  meals: DietPlanMeal[];
  totalCalories: number;
  totalMacros: MacroNutrients;
};

/** One day of a week plan. */
export type PlanWeekDay = PlanDayMeals & {
  /** A day without meat, fish or eggs: the profile's `meatDays` leave it out. */
  veg?: true;
  /** Fibre, gut health, micronutrients and food volume of the day; rules-engine plans only. */
  nutrition?: PlanNutrition;
};

export type DietPlan = {
  id?: string;
  createdAt?: number;
  dietaryPreference?: DietaryPreference;
  culinaryPreference?: CulinaryPreference;
  allergies?: string[];
  monthlyBudget?: string;
  /**
   * The plan's days: seven, by weekday (0 = Sunday), each different;
   * or one, for a single-day plan such as a fasting day.
   */
  days: PlanWeekDay[];
  notes?: string;
  goal?: Goal;
  targetMacros?: MacroNutrients;
  budgetAnalysis?: {
    estimatedMonthlyTotal?: string;
    budgetTier?: string;
    costSavingTips?: string[];
    /**
     * Set when the cheapest plan that meets the targets still costs more than
     * the budget, in the user's currency per day. The app warns about it.
     */
    overBudget?: { dailyCost: number; dailyBudget: number };
  };
  /**
   * A fasting day: fasting foods only, no grains, pulses, onion or garlic.
   * Made the first time the user marks a day as fasting.
   */
  fastingDay?: PlanDayMeals;
  /** Days marked as fasting ("yyyy-MM-dd"); `fastingDay` is served on them. */
  fastingDates?: string[];
  /** Whether the 9-day Navratri fasting preset is toggled active. */
  navratriActive?: boolean;
  /** Coupled NEAT daily step floor paired with diet plan calories. */
  stepFloor?: number;
  /** Whether Weekend Banking (-150 kcal Mon-Fri -> +750 kcal Saturday) was applied. */
  weekendBankingApplied?: boolean;
  /** Count of unique main ingredients used across the week for Zero-Waste budgeting. */
  uniqueIngredientCount?: number;
  /** Gradual adaptation week (1–3) this plan was built for; absent when fully adapted (week 4). */
  adaptationWeek?: AdaptationWeek;
  /** How the plan was made; rules-engine plans only. */
  generator?: { engine: "rules"; version: number; variant: number };
};

/** What happened to one planned meal on one day. */
export type PlanMealStatus = {
  status: "eaten" | "skipped";
  /** The meal it was logged as, when eaten. */
  mealId?: string;
  at: number;
  /** Food names recorded into foodMemory so Undo reverts the exact keys. */
  foods?: string[];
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
  /** Epoch ms when the mesocycle started, used to schedule Week 5-6 deloads. */
  createdAt?: number;
  /** Warm-up duration in minutes (10 for seniors 60+, 5 default). */
  warmUpMinutes?: number;
  /** Multiplier applied when Ramzan recovery reduction (0.75) is active. */
  ramzanVolumeScale?: number;
  /** How the plan was made; rules-engine plans only. */
  generator?: { engine: "rules"; version: number; variant: number };
  /**
   * The weekdays (0 = Sunday) the days are trained on, in order; the other
   * days are rest. Unset: the next day in turn on any day.
   */
  weekdays?: number[];
};
