import { useEffect, useMemo, useState } from "react";
import { useMMKVString } from "react-native-mmkv";
import { addDays, format, startOfDay, startOfWeek } from "date-fns";
import { storage } from "../storage/mmkv";
import { defaultProfile } from "./repositories/profileRepository";
import { getFirstDayOfWeek } from "./repositories/settingsRepository";
import type { Meal, MealItem, MealWithItems, Profile } from "./types";
import type { DietPlan, PlanDayLog, WorkoutPlan } from "@/shared/plans";
import { getPlanDay, PLAN_LOG_PREFIX } from "./repositories/planLogRepository";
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
 * repositories), replacing Convex's reactive `useQuery`.
 *
 * Keys must match the repository constants:
 *   profile -> "profile", meals -> "meals", meal items -> "meal_items".
 */

function parse<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function useProfile(): Profile {
  const [raw] = useMMKVString("profile", storage);
  return useMemo(() => parse<Profile>(raw, defaultProfile), [raw]);
}

export function useAllMeals(): Meal[] {
  const [raw] = useMMKVString("meals", storage);
  return useMemo(() => parse<Meal[]>(raw, []), [raw]);
}

export function useAllMealItems(): MealItem[] {
  const [raw] = useMMKVString("meal_items", storage);
  return useMemo(() => parse<MealItem[]>(raw, []), [raw]);
}

export function useMeal(mealId: string | undefined): Meal | null {
  const meals = useAllMeals();
  return useMemo(
    () => (mealId ? (meals.find((m) => m.id === mealId) ?? null) : null),
    [meals, mealId]
  );
}

export function useMealItems(mealId: string | undefined): MealItem[] {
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
 * Groups the current week's non-deleted meals into 7 buckets, starting from
 * the user's localized first day of the week (Sunday, Monday, or Saturday).
 * Mirrors the former getWeekMeals server query used by the home screen.
 */
export function useWeekMeals(): Meal[][] {
  const meals = useAllMeals();
  const rollover = useProfile().data?.dayRolloverMinutes ?? 0;
  const weekStartsOn = getFirstDayOfWeek();
  return useMemo(() => {
    const activeDay = new Date(dayOf(Date.now(), rollover));
    const weekStart = startOfDay(startOfWeek(activeDay, { weekStartsOn })).getTime();
    const buckets: Meal[][] = Array.from({ length: 7 }, () => []);
    for (const meal of meals) {
      if (meal.status !== "done") continue;
      for (let i = 0; i < 7; i++) {
        const day = addLocalDays(weekStart, i);
        const dayStart = wakingDayStart(day, rollover);
        const nextDayStart = wakingDayEnd(day, rollover);
        if (meal.createdAt >= dayStart && meal.createdAt < nextDayStart) {
          buckets[i].push(meal);
          break;
        }
      }
    }
    for (const bucket of buckets) {
      bucket.sort((a, b) => a.createdAt - b.createdAt);
    }
    return buckets;
  }, [meals, weekStartsOn, rollover]);
}

/** The meals for a single day of the current week (0 = Monday). */
export function useDayMeals(dayIndex: number): Meal[] {
  const week = useWeekMeals();
  return useMemo(() => week[dayIndex] ?? [], [week, dayIndex]);
}

export function useMealPlan(): DietPlan | null {
  const [raw] = useMMKVString("active_meal_plan", storage);
  return useMemo(() => parse<DietPlan | null>(raw, null), [raw]);
}

export function useWorkoutPlan(): WorkoutPlan | null {
  const [raw] = useMMKVString("active_workout_plan", storage);
  return useMemo(() => parse<WorkoutPlan | null>(raw, null), [raw]);
}

/** One day's eaten / skipped planned meals (key: yyyy-MM-dd). */
export function usePlanDay(key: string): PlanDayLog {
  const [raw] = useMMKVString(PLAN_LOG_PREFIX + key, storage);
  return useMemo(() => parse<PlanDayLog>(raw, {}), [raw]);
}

/**
 * The last week of plan logs, re-read whenever any of them changes, for
 * values that span days (the weekly consistency score). Keyed yyyy-MM-dd.
 */
export function useRecentPlanDays(): ReadonlyMap<string, PlanDayLog> {
  const [days, setDays] = useState(readRecentPlanDays);
  useEffect(() => {
    const listener = storage.addOnValueChangedListener((key) => {
      if (key.startsWith(PLAN_LOG_PREFIX)) setDays(readRecentPlanDays());
    });
    return () => {
      listener.remove();
    };
  }, []);
  return days;
}

function readRecentPlanDays(): ReadonlyMap<string, PlanDayLog> {
  const today = startOfDay(new Date());
  const days = new Map<string, PlanDayLog>();
  for (let back = 0; back < 7; back++) {
    const key = format(addDays(today, -back), "yyyy-MM-dd");
    days.set(key, getPlanDay(key));
  }
  return days;
}

/** Saved recipes, most recently used first. */
export function useRecipes(): Recipe[] {
  const [raw] = useMMKVString(RECIPES_KEY, storage);
  return useMemo(() => sortRecipes(parse<Recipe[]>(raw, [])), [raw]);
}

/** Starred foods, newest first. */
export function useFavouriteFoods(): FavouriteFood[] {
  const [raw] = useMMKVString(FAVOURITE_FOODS_KEY, storage);
  return useMemo(() => sortFavourites(parse<FavouriteFood[]>(raw, [])), [raw]);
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
  const rollover = useProfile().data?.dayRolloverMinutes ?? 0;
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
