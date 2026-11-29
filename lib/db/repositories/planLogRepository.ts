import type { DietPlanMeal, PlanDayLog, PlanMealStatus } from "@/shared/plans";
import { dayKey } from "@/lib/mealPlan/planDay";
import { storage } from "../../storage/mmkv";
import { deleteMeal, getMeal } from "./mealRepository";
import { logDietPlanMeal } from "./mealPlanRepository";

/**
 * Which planned meals were eaten or skipped, one document per day under
 * `plan_log_<yyyy-MM-dd>` (synced as `plan_log`). Eating a planned meal also
 * logs it like any other meal, so day totals need no plan awareness.
 */

export const PLAN_LOG_PREFIX = "plan_log_";

function parse(raw: string | undefined): PlanDayLog {
  if (!raw) return {};
  try {
    return JSON.parse(raw) as PlanDayLog;
  } catch {
    return {};
  }
}

export function getPlanDay(key: string): PlanDayLog {
  return parse(storage.getString(PLAN_LOG_PREFIX + key));
}

function savePlanDay(key: string, log: PlanDayLog): void {
  if (Object.keys(log).length === 0) storage.delete(PLAN_LOG_PREFIX + key);
  else storage.set(PLAN_LOG_PREFIX + key, JSON.stringify(log));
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
  savePlanDay(key, { ...log, [mealKey]: { status: "eaten", mealId, at: Date.now() } });
  return mealId;
}

/** Marks the planned meal skipped, removing it from the log if it was eaten. */
export function markPlanMealSkipped(mealKey: string, date = new Date()): void {
  const key = dayKey(date);
  const log = getPlanDay(key);
  removeLoggedMeal(log[mealKey]);
  savePlanDay(key, { ...log, [mealKey]: { status: "skipped", at: Date.now() } });
}

/** Back to unmarked; an eaten meal is taken out of the log again. */
export function clearPlanMeal(mealKey: string, date = new Date()): void {
  const key = dayKey(date);
  const log = getPlanDay(key);
  if (!log[mealKey]) return;
  removeLoggedMeal(log[mealKey]);
  const { [mealKey]: _removed, ...rest } = log;
  savePlanDay(key, rest);
}

function removeLoggedMeal(status: PlanMealStatus | undefined): void {
  if (status?.status === "eaten" && status.mealId) deleteMeal(status.mealId);
}

export function resetPlanLog(): void {
  for (const key of storage.getAllKeys()) {
    if (key.startsWith(PLAN_LOG_PREFIX)) storage.delete(key);
  }
}
