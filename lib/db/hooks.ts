import { useMemo } from "react";
import { useStoredJson } from "../storage/mmkv";
import { defaultProfile, PROFILE_KEY } from "./repositories/profileRepository";
import { hydrateMealItems, MEAL_ITEMS_KEY, MEAL_NUTRIENT_CATALOG_KEY, MEALS_KEY } from "./repositories/mealRepository";
import { ACTIVE_MEAL_PLAN_KEY } from "./repositories/mealPlanRepository";
import { ACTIVE_WORKOUT_PLAN_KEY } from "./repositories/workoutPlanRepository";
import { WEIGH_INS_KEY, type WeighIn } from "./repositories/bodyweightRepository";
import { HEALTH_MARKERS_KEY } from "./repositories/healthMarkerRepository";
import { bucketKey, monthKeyOfDay } from "./repositories/dailyInputsRepository";
import { type DailyInputEntry, type DailyInputMonth, type HealthMarkerEntry, type Meal, type MealItem, type MealWithItems, type Nutrients, type Profile, dayRollover } from "@/shared/domain";
import type { DietPlan, PlanDayLog, WorkoutPlan } from "@/shared/plans";
import { planLogMonthKey, type PlanMonthBucket } from "./repositories/planLogRepository";
import { RECIPES_KEY, sortRecipes, type Recipe } from "./repositories/recipeRepository";
import {
  FAVOURITE_FOODS_KEY,
  getFrequentFoods,
  sortFavourites,
  type FavouriteFood,
  type FrequentFood,
} from "./repositories/foodShortcutsRepository";
import { addLocalDays, dayOf, isLogged, wakingDayEnd, wakingDayStart } from "../progress/streaks";

/**
 * Reactive read hooks over the MMKV-backed local stores. These re-render
 * automatically when the underlying keys change (writes go through the
 * repositories).
 */

/** The fallback for list stores: shared, so an empty store keeps one identity. */
const NONE: never[] = [];
const NO_PLAN_DAY: PlanDayLog = {};

export function useProfile(): Profile {
  return useStoredJson(PROFILE_KEY, defaultProfile)[0];
}

export function useAllMeals(): Meal[] {
  return useStoredJson<Meal[]>(MEALS_KEY, NONE)[0];
}

const NO_CATALOG: Record<string, Nutrients> = {};
const NO_PLAN_MONTH: PlanMonthBucket = {};
const NO_DAILY_MONTH: DailyInputMonth = {};

export function useAllMealItems(): MealItem[] {
  const [raw] = useStoredJson<MealItem[]>(MEAL_ITEMS_KEY, NONE);
  const [catalog] = useStoredJson<Record<string, Nutrients>>(MEAL_NUTRIENT_CATALOG_KEY, NO_CATALOG);
  return useMemo(
    () => (raw.length === 0 ? NONE : hydrateMealItems(raw, catalog)),
    [raw, catalog],
  );
}

export function useMeal(mealId: string | undefined): Meal | null {
  const meals = useAllMeals();
  return useMemo(
    () => (mealId ? (meals.find((m) => m.id === mealId) ?? null) : null),
    [meals, mealId]
  );
}

function useMealItems(mealId: string | undefined): MealItem[] {
  const items = useAllMealItems();
  return useMemo(
    () => (mealId ? items.filter((i) => i.mealId === mealId) : []),
    [items, mealId]
  );
}

export function useMealWithItems(
  mealId: string | undefined
): MealWithItems | null {
  const meal = useMeal(mealId);
  const mealItems = useMealItems(mealId);
  return useMemo(
    () => (meal ? { meal, mealItems } : null),
    [meal, mealItems]
  );
}

export function useMealItem(itemId: string | undefined): MealItem | null {
  const items = useAllMealItems();
  return useMemo(
    () => (itemId ? (items.find((i) => i.id === itemId) ?? null) : null),
    [items, itemId]
  );
}

/**
 * Done meals of the last `count` days, oldest first, ending with today (the
 * waking day, after rollover). Home's strip: every day it shows has happened.
 */
export function useRecentDaysMeals(count = 7): Meal[][] {
  const meals = useAllMeals();
  const rollover = dayRollover(useProfile().data);
  return useMemo(() => {
    const today = dayOf(Date.now(), rollover);
    const first = addLocalDays(today, -(count - 1));
    const buckets: Meal[][] = Array.from({ length: count }, () => []);
    const start = wakingDayStart(first, rollover);
    const end = wakingDayEnd(today, rollover);
    for (const meal of meals) {
      if (meal.status !== "done" || meal.createdAt < start || meal.createdAt >= end) continue;
      for (let i = 0; i < count; i++) {
        const day = addLocalDays(first, i);
        if (meal.createdAt >= wakingDayStart(day, rollover) && meal.createdAt < wakingDayEnd(day, rollover)) {
          buckets[i].push(meal);
          break;
        }
      }
    }
    for (const bucket of buckets) bucket.sort((a, b) => a.createdAt - b.createdAt);
    return buckets;
  }, [meals, rollover, count]);
}

/** Done meals of one waking day, given its local-midnight start (as `dayOf` returns). */
export function useMealsOfDay(day: number): Meal[] {
  const meals = useAllMeals();
  const rollover = dayRollover(useProfile().data);
  return useMemo(() => {
    const start = wakingDayStart(day, rollover);
    const end = wakingDayEnd(day, rollover);
    return meals
      .filter((m) => m.status === "done" && m.createdAt >= start && m.createdAt < end)
      .sort((a, b) => a.createdAt - b.createdAt);
  }, [meals, rollover, day]);
}

export function useMealPlan(): DietPlan | null {
  return useStoredJson<DietPlan | null>(ACTIVE_MEAL_PLAN_KEY, null)[0];
}

export function useWorkoutPlan(): WorkoutPlan | null {
  return useStoredJson<WorkoutPlan | null>(ACTIVE_WORKOUT_PLAN_KEY, null)[0];
}

/** One day's eaten / skipped planned meals (key: yyyy-MM-dd), read from monthly bucket. */
export function usePlanDay(key: string): PlanDayLog {
  const [bucket] = useStoredJson<PlanMonthBucket>(planLogMonthKey(key), NO_PLAN_MONTH);
  return bucket[key] ?? NO_PLAN_DAY;
}

/** Every weigh-in, oldest first. */
export function useWeighIns(): WeighIn[] {
  const [weighIns] = useStoredJson<WeighIn[]>(WEIGH_INS_KEY, NONE);
  return useMemo(() => [...weighIns].sort((a, b) => a.at - b.at), [weighIns]);
}

/** All recorded blood & cardiovascular health markers, oldest first. */
export function useHealthMarkers(): HealthMarkerEntry[] {
  const [entries] = useStoredJson<HealthMarkerEntry[]>(HEALTH_MARKERS_KEY, NONE);
  return useMemo(() => [...entries].sort((a, b) => a.at - b.at), [entries]);
}

/** One day's Health Connect / recovery input (key: yyyy-MM-dd), read from monthly bucket. */
export function useDailyInput(day: string): DailyInputEntry | undefined {
  const [bucket] = useStoredJson<DailyInputMonth>(bucketKey(monthKeyOfDay(day)), NO_DAILY_MONTH);
  return bucket[day];
}

/** Saved recipes, most recently used first. */
export function useRecipes(): Recipe[] {
  const [recipes] = useStoredJson<Recipe[]>(RECIPES_KEY, NONE);
  return useMemo(() => sortRecipes(recipes), [recipes]);
}

/** Starred foods, newest first. */
export function useFavouriteFoods(): FavouriteFood[] {
  const [foods] = useStoredJson<FavouriteFood[]>(FAVOURITE_FOODS_KEY, NONE);
  return useMemo(() => sortFavourites(foods), [foods]);
}

/** Foods logged most often lately, each at its latest portion. */
export function useFrequentFoods(limit?: number): FrequentFood[] {
  const meals = useAllMeals();
  const items = useAllMealItems();
  return useMemo(() => getFrequentFoods(meals, items, Date.now(), limit), [meals, items, limit]);
}

/** Yesterday's logged meals with items, oldest first: candidates to copy. */
export function useYesterdayMeals(): Meal[] {
  const meals = useAllMeals();
  const rollover = dayRollover(useProfile().data);
  return useMemo(() => {
    const today = dayOf(Date.now(), rollover);
    const yesterday = addLocalDays(today, -1);
    const yesterdayStart = wakingDayStart(yesterday, rollover);
    const todayStart = wakingDayStart(today, rollover);
    return meals
      .filter((m) => isLogged(m) && m.status === "done" && m.createdAt >= yesterdayStart && m.createdAt < todayStart)
      .sort((a, b) => a.createdAt - b.createdAt);
  }, [meals, rollover]);
}
