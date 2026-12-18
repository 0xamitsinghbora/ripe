import { readJson, writeJson } from "../../storage/mmkv";
import type { QueuedTextMeal } from "@/lib/meal/textMealQueue";

export const TEXT_MEAL_QUEUE_KEY = "text_meal_queue";

export function getTextMealQueue(): QueuedTextMeal[] {
  return readJson<QueuedTextMeal[]>(TEXT_MEAL_QUEUE_KEY, []);
}

export function enqueueTextMeal(entry: QueuedTextMeal): void {
  writeJson(TEXT_MEAL_QUEUE_KEY, [...getTextMealQueue().filter((e) => e.mealId !== entry.mealId), entry]);
}

export function markTextMealTried(mealId: string, now: number): void {
  writeJson(
    TEXT_MEAL_QUEUE_KEY,
    getTextMealQueue().map((e) => (e.mealId === mealId ? { ...e, attempts: e.attempts + 1, lastTriedAt: now } : e)),
  );
}

export function removeQueuedTextMeal(mealId: string): void {
  writeJson(TEXT_MEAL_QUEUE_KEY, getTextMealQueue().filter((e) => e.mealId !== mealId));
}

export function isQueuedTextMeal(mealId: string): boolean {
  return getTextMealQueue().some((e) => e.mealId === mealId);
}

export function resetTextMealQueue(): void {
  writeJson(TEXT_MEAL_QUEUE_KEY, []);
}
