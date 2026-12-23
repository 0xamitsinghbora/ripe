import type { DietPlanMeal, PlanDayLog, PlanMealStatus } from "@/shared/plans";
import { dayKey } from "@/lib/mealPlan/planDay";
import { readJson, storage, writeJson } from "../../storage/mmkv";
import { deleteMeal, getMeal, getMealWithItems } from "./mealRepository";
import { logDietPlanMeal } from "./mealPlanRepository";
import { rememberPlanMealOutcome, revertPlanMealOutcome } from "@/lib/food/personal";

/**
 * Which planned meals were eaten or skipped, bucketed by month under
 * `plan_log_<yyyy-MM>` (12 keys/year instead of 365). Eating a planned meal
 * also logs it like any other meal, so day totals need no plan awareness.
 */

export const PLAN_LOG_PREFIX = "plan_log_";
export type PlanMonthBucket = Record<string, PlanDayLog>;

export function planLogMonthKey(key: string): string {
  return `${PLAN_LOG_PREFIX}${key.slice(0, 7)}`;
}

function getPlanDay(key: string): PlanDayLog {
  const bucket = readJson<PlanMonthBucket>(planLogMonthKey(key), {});
  return bucket[key] ?? {};
}

function savePlanDay(key: string, log: PlanDayLog): void {
  const storageKey = planLogMonthKey(key);
  const bucket = readJson<PlanMonthBucket>(storageKey, {});
  if (Object.keys(log).length === 0) {
    const { [key]: _removed, ...rest } = bucket;
    if (Object.keys(rest).length === 0) storage.delete(storageKey);
    else writeJson(storageKey, rest);
  } else {
    writeJson(storageKey, { ...bucket, [key]: log });
  }
}

/** Logs the planned meal as eaten today and returns the logged meal's id. */
export function markPlanMealEaten(mealKey: string, meal: DietPlanMeal, date = new Date()): string {
  const key = dayKey(date);
  const log = getPlanDay(key);
  const existing = log[mealKey];
  if (existing?.status === "eaten" && existing.mealId && getMeal(existing.mealId)?.status === "done") {
    return existing.mealId;
  }
  const mealId = logDietPlanMeal(meal);
  const at = Date.now();
  const foods = meal.foods.map((f) => f.name);
  savePlanDay(key, { ...log, [mealKey]: { status: "eaten", mealId, at, foods } });
  rememberPlanMealOutcome(foods, "eaten", [...(meal.flavors ?? []), ...(meal.textures ?? [])], at);
  return mealId;
}

/** Back to unmarked; an eaten meal is taken out of the log and food memory again. */
export function clearPlanMeal(mealKey: string, date = new Date()): void {
  const key = dayKey(date);
  const log = getPlanDay(key);
  const entry = log[mealKey];
  if (!entry) return;
  if (entry.status === "eaten") {
    const foods = entry.foods ?? (entry.mealId ? getMealWithItems(entry.mealId)?.mealItems.map((i) => i.name) ?? [] : []);
    revertPlanMealOutcome(foods, "eaten", entry.at);
  }
  removeLoggedMeal(entry);
  const { [mealKey]: _removed, ...rest } = log;
  savePlanDay(key, rest);
}

function removeLoggedMeal(status: PlanMealStatus | undefined): void {
  if (status?.status === "eaten" && status.mealId) deleteMeal(status.mealId);
}

/** Meal ids created by marking a planned meal eaten (excluded from off-plan log boosts). */
export function getLoggedPlanMealIds(): Set<string> {
  const ids = new Set<string>();
  for (const key of storage.getAllKeys()) {
    if (!key.startsWith(PLAN_LOG_PREFIX)) continue;
    const bucket = readJson<PlanMonthBucket>(key, {});
    for (const dayLog of Object.values(bucket)) {
      for (const entry of Object.values(dayLog)) {
        if (entry?.status === "eaten" && entry.mealId) ids.add(entry.mealId);
      }
    }
  }
  return ids;
}

export function resetPlanLog(): void {
  for (const key of storage.getAllKeys()) {
    if (key.startsWith(PLAN_LOG_PREFIX)) storage.delete(key);
  }
}
