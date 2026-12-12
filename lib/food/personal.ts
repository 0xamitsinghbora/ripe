import { useMemo } from "react";
import { useMMKVString } from "react-native-mmkv";
import type { ContainerKind, PersonalContainer, PersonalContext, PlanBanditContext } from "@/shared/api";
import type { ItemPortion } from "@/shared/domain";
import generateId from "../db/id";
import { storage } from "../storage/mmkv";
import {
  buildBanditContext,
  emptyFoodMemory,
  foodPreferencesFromHistory,
  memoryContext,
  withPlanOutcomes,
  withPortion,
  withRename,
  withToggleAutopilotStaple,
  withUnitCorrection,
  type FoodMemory,
  type PlanOutcome,
} from "./foodMemory";

/**
 * How this user eats, kept on the device and sent with each analysis
 * (`PersonalContext`): their own katoris, bowls and glasses (ISS-041) and
 * what they corrected before (ISS-042).
 */

export const CONTAINERS_KEY = "my_containers";
export const FOOD_MEMORY_KEY = "food_memory";
export const MAX_CONTAINERS = 10;

export type SavedContainer = PersonalContainer & { id: string };

function readJson<T>(key: string, fallback: T): T {
  const raw = storage.getString(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// --- Containers --------------------------------------------------------------

export function readContainers(): SavedContainer[] {
  return readJson<SavedContainer[]>(CONTAINERS_KEY, []);
}

export function useContainers(): SavedContainer[] {
  const [raw] = useMMKVString(CONTAINERS_KEY, storage);
  return useMemo(() => {
    try {
      return raw ? (JSON.parse(raw) as SavedContainer[]) : [];
    } catch {
      return [];
    }
  }, [raw]);
}

export function addContainer(container: { name: string; kind: ContainerKind; ml: number }): void {
  const list = readContainers();
  if (list.length >= MAX_CONTAINERS) return;
  const name = container.name.trim() || container.kind;
  const ml = Math.round(Math.min(2000, Math.max(10, container.ml)));
  storage.set(CONTAINERS_KEY, JSON.stringify([...list, { id: generateId(), name, kind: container.kind, ml }]));
}

export function deleteContainer(id: string): void {
  storage.set(CONTAINERS_KEY, JSON.stringify(readContainers().filter((c) => c.id !== id)));
}

// --- Correction memory -------------------------------------------------------

function readMemory(): FoodMemory {
  return readJson<FoodMemory>(FOOD_MEMORY_KEY, emptyFoodMemory());
}

/** The user switched a recognized dish to another name. */
export function rememberRename(from: string, to: string): void {
  storage.set(FOOD_MEMORY_KEY, JSON.stringify(withRename(readMemory(), from, to, Date.now())));
}

/** The user set their amount of a food. */
export function rememberPortion(name: string, grams: number): void {
  storage.set(FOOD_MEMORY_KEY, JSON.stringify(withPortion(readMemory(), name, grams, Date.now())));
}

/** The user set the grams of an item measured in a household vessel: learn the vessel's size (ISS-058). */
export function rememberUnitCorrection(itemId: string, portion: ItemPortion, grams: number): void {
  const memory = withUnitCorrection(readMemory(), { ...portion, itemId, grams }, Date.now());
  storage.set(FOOD_MEMORY_KEY, JSON.stringify(memory));
}

/** Records planned meal outcomes (eaten, skipped, swapped) for future meal plan scoring (ISS-066, ISS-084). */
export function rememberPlanMealOutcome(
  foodNames: readonly string[],
  outcome: PlanOutcome,
  tags: readonly string[] = [],
): void {
  if (foodNames.length === 0) return;
  storage.set(FOOD_MEMORY_KEY, JSON.stringify(withPlanOutcomes(readMemory(), foodNames, outcome, Date.now(), tags)));
}

/** Toggles whether a food/dish is pinned as an Autopilot Staple bypassing recency cooldowns (ISS-084). */
export function toggleAutopilotStaple(foodName: string): string[] {
  const next = withToggleAutopilotStaple(readMemory(), foodName);
  storage.set(FOOD_MEMORY_KEY, JSON.stringify(next));
  return next.autopilotStaples ?? [];
}

export function getAutopilotStaples(): string[] {
  return readMemory().autopilotStaples ?? [];
}

/** Current UCB/recency/boredom/seasonal-drop context for `MealPlanRequest.bandit` (ISS-084). */
export function currentBanditContext(newThisWeekFoods: readonly string[] = []): PlanBanditContext | undefined {
  return buildBanditContext(readMemory(), Date.now(), newThisWeekFoods);
}

/**
 * Learned per-food preference weights in [-1, 1] from plan outcomes and off-plan
 * logged food counts; undefined when empty (ISS-066).
 */
export function currentFoodPreferences(offPlanCounts?: ReadonlyMap<string, number>): Record<string, number> | undefined {
  const prefs = foodPreferencesFromHistory(readMemory(), offPlanCounts);
  return Object.keys(prefs).length > 0 ? prefs : undefined;
}

/** Everything personal, for `Reset Data`. */
export function resetPersonal(): void {
  storage.delete(CONTAINERS_KEY);
  storage.delete(FOOD_MEMORY_KEY);
}

/** What goes with an analysis request; undefined when there's nothing yet. */
export function personalContext(): PersonalContext | undefined {
  const containers = readContainers().map(({ name, kind, ml }) => ({ name, kind, ml }));
  const context: PersonalContext = { ...(containers.length > 0 ? { containers } : {}), ...memoryContext(readMemory()) };
  return Object.keys(context).length > 0 ? context : undefined;
}
