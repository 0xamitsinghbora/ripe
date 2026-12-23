/**
 * Shared types and core tolerances/constants for the rules-based meal engine.
 */
import type { PlanBanditContext } from "../../../../shared/api";
import type { CityTier, CookedMeal, IndianRegion, KitchenAppliance, LifestyleCondition, MacroNutrients, MealCook, Goal, MenopauseStage, PantryStaple, SkinConcern, StaplePrices } from "../../../../shared/domain";
import type { DietaryPreference } from "../../../../shared/plans";
import type { NutrientTargets, PlanNutrientKey, PlanNutrients } from "../../../../shared/plans/nutrients";
import type { AdaptationWeek } from "../../../../shared/plans/adaptation";
import type { BudgetTier, FoodTemplate, IndianSeason } from "../../../../shared/plans/regionalDatabases";
import type { FoodRole, MealArchetype, MealType, ResolvedCulinary } from "./mealArchetypes";

export const MEAL_ENGINE_VERSION = 25;
/**
 * Mixed into the random seeds. Kept apart from the version so a change that
 * only touches some plans (v15: Indian budgets and repeats) doesn't reshuffle
 * every other plan too. Bump it to reshuffle on purpose.
 */
export const SEED_VERSION = 15;

export const MAX_ATTEMPTS = 8;
export const MAX_SWAP_VARIANTS = 12;

export type NormalizedMealRequest = {
  diet: DietaryPreference;
  cuisine: ResolvedCulinary;
  /** Lowercase, trimmed, sorted, without "none". */
  allergies: string[];
  budget: BudgetTier;
  goal: Goal;
  /** 2: Ramzan, Sehri and Iftar. */
  mealsPerDay: 2 | 3 | 4 | 5;
  targets: MacroNutrients;
  /** A fasting day: fasting foods only, vegetarian. */
  fasting?: true;
  variant: number;
  /** Set on a plan's vegetarian day: the main day's diet, whose foods it steers away from. */
  mainDiet?: DietaryPreference;
  /** Foods the user doesn't want, lowercase and sorted; absent when there are none. */
  avoid?: string[];
  /** Sex and body weight, which set the micronutrient and amino acid targets; absent when unknown. */
  person?: { sex?: "male" | "female"; weightKg?: number; menopauseStage?: MenopauseStage };
  /**
   * The user's appliances, sorted, when they can't cook everything (no stove
   * or induction); foods they can't make are left out. Absent otherwise.
   */
  kitchen?: KitchenAppliance[];
  /**
   * Most the day's food may cost, in the food list's currency (INR for the
   * Indian list, USD for the others). Set for users in India only.
   */
  dailyBudget?: number;
  /** Indian plans: the part of India whose food the plan leans towards. Absent: all of India. */
  region?: IndianRegion;
  /** 7: a week, each day different; 1: a single day (a fasting day). */
  days: 1 | 7;
  /**
   * Weekdays (0 = Sunday) meat, fish and eggs are eaten, when the diet has
   * them and some days are left out; the other days are vegetarian. Week plans only.
   */
  meatDays?: number[];
  /** Most minutes the user has to make a meal, weekdays and weekends. Absent: no limit. */
  time?: { weekday?: number; weekend?: number };
  /** Meals someone else makes; absent when the user makes them all. */
  cooks?: Partial<Record<CookedMeal, Exclude<MealCook, "self">>>;
  /** Travel mode with hotel / dining out: restricts to menu-available foods without carry boxes. */
  diningOut?: true;
  /** The kitchen has a pressure cooker: dal and rajma take a third of the time. */
  pressureCooker: boolean;
  /** Dinner cooked once and eaten again at the next weekday's lunch: week plans with a fridge. */
  leftovers?: true;
  /** Indian season derived from request.month. Absent when month is omitted. */
  season?: IndianSeason;
  /** Normalized per-food preference weights in [-1, 1]. Absent when empty. */
  foodPreferences?: Record<string, number>;
  /** Layers 3 & 4 UCB exploration, recency/boredom cooldowns & seasonal drops. */
  bandit?: PlanBanditContext;
  /** Everyday staples already at home. Absent when none picked. */
  pantry?: PantryStaple[];
  /** City tier price multiplier: tier1 = 1.15x, tier2 = 1.0x. Absent when unset. */
  cityTier?: CityTier;
  /** Local INR staple price overrides. Absent when empty. */
  staplePrices?: StaplePrices;
  /** Non-blocking doctor-cleared lifestyle conditions. */
  lifestyleConditions?: LifestyleCondition[];
  /** Skin concerns: food-first nudges (low-GI, liquid milk soft penalty, micronutrient focus). */
  skinConcerns?: SkinConcern[];
  /** Weekend Banking opt-in: up to 150 kcal off Mon-Fri, all of it given back on Saturday. */
  weekendBanking?: true;
  /** Ramzan schedule (Sehri / Iftar / optional Post-Taraweeh Snack). */
  ramzanMode?: true;
  /** Only when it applies (2 or 3 meals, not Ramzan), so other plans keep their seeds. */
  skipBreakfast?: true;
  /** Coupled NEAT daily step floor. */
  stepFloor: number;
  /** Gradual adaptation week (1–3 ramp; omitted when 4 / full targets so existing seeds stay stable). */
  adaptationWeek?: AdaptationWeek;
};

/** Diets that eat meat, fish or eggs on some days. */

export type Context = {
  req: NormalizedMealRequest;
  /** Allowed foods, sorted by name. */
  pool: FoodTemplate[];
  /** Foods to leave out whenever anything else fits (see `isAvoided`). */
  avoid: readonly string[];
  mainDay?: { bySlot: readonly (ReadonlySet<string> | undefined)[]; all: ReadonlySet<string> };
  /** The day's nutrient targets (`nutrientTargetsFor`). */
  targets: NutrientTargets;
  /** Learned preference map, cached as a lowercase lookup set on bestDay (optional). */
  pantry?: ReadonlySet<PantryStaple>;
  /** The week so far, on a week plan. */
  week?: WeekState;
  /** The weekday being planned (0 = Sunday); absent for a single day. */
  weekday?: number;
  /** Last night's dishes that keep, for today's lunch. */
  leftovers?: readonly FoodTemplate[];
};

/** What the other days of a week plan already hold. */
export type WeekState = {
  /** Times each dish (lowercase name) is planned on other days; dishes that repeat freely aren't counted. */
  counts: ReadonlyMap<string, number>;
  /** By slot: dishes in the same slot the day before and the day after. */
  neighbors: readonly (ReadonlySet<string> | undefined)[];
  /** Main ingredients the week already uses (see `mainIngredients`). */
  ingredients: ReadonlySet<string>;
  /** Weekly micronutrients trailing < 90% of rolling RDA so remaining days close the gap. */
  shortfallMicros?: ReadonlySet<PlanNutrientKey>;
};

/** Afternoon ~4 PM anti-craving snack slot index for 4- or 5-meal schedules. */

export type DayCoverage = {
  /** Vitamins and minerals, in their units. */
  nutrients: PlanNutrients;
  probiotic: boolean;
  prebiotic: boolean;
  prebioticScore: number;
  hasCrunchy: boolean;
  hasCreamySoft: boolean;
  fiber: number;
  fiberTarget: number;
};

/** Past this share of the fibre target, more fibre counts against a food. */

export type Item = {
  food: FoodTemplate;
  role: FoodRole;
  optional: boolean;
  bounds: [number, number];
  grams: number;
  /** Every allowed food for the role, for the improvement pass. */
  alternatives: FoodTemplate[];
  /** Last night's dish, reheated: never swapped. */
  leftover?: true;
};

export type DraftMeal = {
  slotIndex: number;
  mealType: MealType;
  archetype: MealArchetype;
  items: Item[];
  target: MacroNutrients;
};

/**
 * Fills an archetype's roles, or returns null when a required role has no
 * food (or, without `allowRepeats`, only foods already eaten today).
 */

export const TOLERANCE = { kcal: 0.07, proteinFloor: 0.9, proteinCeiling: 1.25, carbs: 0.15, fat: 0.15, budget: 0.1, oil: 0.1, swapCost: 0.15 } as const;
/** How tightly the portion solver aims at the middle of each range: tighter than the range, so rounding stays inside it. */
export const AIM = { kcal: 0.05, protein: 0.05, carbs: 0.12, fat: 0.12 } as const;

export type MealViolation = string;
