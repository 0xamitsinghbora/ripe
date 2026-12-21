import type { PersonalContext, PlanBanditContext } from "@/shared/api";
import type { ItemPortion } from "@/shared/domain";
import { readJson, storage, writeJson } from "../storage/mmkv";
import {
  buildBanditContext,
  emptyFoodMemory,
  foodPreferencesFromHistory,
  memoryContext,
  withPlanOutcomes,
  withoutPlanOutcome,
  withPortion,
  withRename,
  withToggleAutopilotStaple,
  withUnitCorrection,
  type FoodMemory,
  type PlanOutcome,
} from "./foodMemory";

/**
 * How this user eats, kept on the device and sent with each analysis
 * (`PersonalContext`): what they corrected before.
 */

const FOOD_MEMORY_KEY = "food_memory";

function readMemory(): FoodMemory {
  return readJson<FoodMemory>(FOOD_MEMORY_KEY, emptyFoodMemory());
}

/** The user switched a recognized dish to another name. */
export function rememberRename(from: string, to: string): void {
  writeJson(FOOD_MEMORY_KEY, withRename(readMemory(), from, to, Date.now()));
}

/** The user set their amount of a food. */
export function rememberPortion(name: string, grams: number): void {
  writeJson(FOOD_MEMORY_KEY, withPortion(readMemory(), name, grams, Date.now()));
}

/** The user set the grams of an item measured in a household vessel: learn the vessel's size. */
export function rememberUnitCorrection(itemId: string, portion: ItemPortion, grams: number): void {
  writeJson(FOOD_MEMORY_KEY, withUnitCorrection(readMemory(), { ...portion, itemId, grams }, Date.now()));
}

/** Records planned meal outcomes (eaten, skipped, swapped) for future meal plan scoring. */
export function rememberPlanMealOutcome(
  foodNames: readonly string[],
  outcome: PlanOutcome,
  tags: readonly string[] = [],
  at = Date.now(),
): void {
  if (foodNames.length === 0) return;
  writeJson(FOOD_MEMORY_KEY, withPlanOutcomes(readMemory(), foodNames, outcome, at, tags));
}

/** Reverts a planned meal outcome recorded by `rememberPlanMealOutcome` (e.g. on Undo). */
export function revertPlanMealOutcome(
  foodNames: readonly string[],
  outcome: PlanOutcome,
  recordedAt?: number,
): void {
  if (foodNames.length === 0) return;
  writeJson(FOOD_MEMORY_KEY, withoutPlanOutcome(readMemory(), foodNames, outcome, recordedAt));
}

/** Toggles whether a food/dish is pinned as an Autopilot Staple bypassing recency cooldowns. */
export function toggleAutopilotStaple(foodName: string): string[] {
  const next = withToggleAutopilotStaple(readMemory(), foodName);
  writeJson(FOOD_MEMORY_KEY, next);
  return next.autopilotStaples ?? [];
}

export function getAutopilotStaples(): string[] {
  return readMemory().autopilotStaples ?? [];
}

/** Current UCB/recency/boredom/seasonal-drop context for `MealPlanRequest.bandit`. */
export function currentBanditContext(newThisWeekFoods: readonly string[] = []): PlanBanditContext | undefined {
  return buildBanditContext(readMemory(), Date.now(), newThisWeekFoods);
}

/**
 * Learned per-food preference weights in [-1, 1] from plan outcomes and off-plan
 * logged food counts; undefined when empty.
 */
export function currentFoodPreferences(offPlanCounts?: ReadonlyMap<string, number>): Record<string, number> | undefined {
  const prefs = foodPreferencesFromHistory(readMemory(), offPlanCounts);
  return Object.keys(prefs).length > 0 ? prefs : undefined;
}

/** Everything personal, for `Reset Data`. */
export function resetPersonal(): void {
  storage.delete(FOOD_MEMORY_KEY);
}

/** What goes with an analysis request; undefined when there's nothing yet. */
export function personalContext(): PersonalContext | undefined {
  const context: PersonalContext = { ...memoryContext(readMemory()) };
  return Object.keys(context).length > 0 ? context : undefined;
}
