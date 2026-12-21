import type { DietPlan } from "@/shared/plans";
import { storage, writeJson } from "../storage/mmkv";
import {
  planIdOf,
  readCheckedState,
  shoppingWeekKey,
  type CheckedShoppingState,
} from "./shoppingCheckedLogic";

/**
 * Items ticked off the shopping list, under `shopping_checked`. Tied to the
 * plan and calendar week (Monday–Sunday) they were ticked for, so a new plan
 * or a new week starts with a clean list.
 */

export const SHOPPING_CHECKED_KEY = "shopping_checked";

export { shoppingWeekKey };

export function readChecked(
  raw: string | undefined,
  plan: DietPlan,
  now: Date = new Date(),
  weekStartsOn = 1,
): Set<string> {
  return readCheckedState(raw, plan, now, weekStartsOn);
}

export function setChecked(
  plan: DietPlan,
  key: string,
  isChecked: boolean,
  now: Date = new Date(),
  weekStartsOn = 1,
): void {
  setCheckedKeys(plan, [key], isChecked, now, weekStartsOn);
}

export function setCheckedKeys(
  plan: DietPlan,
  keys: readonly string[],
  isChecked: boolean,
  now: Date = new Date(),
  weekStartsOn = 1,
): void {
  const current = readCheckedState(storage.getString(SHOPPING_CHECKED_KEY), plan, now, weekStartsOn);
  for (const key of keys) {
    if (isChecked) current.add(key);
    else current.delete(key);
  }
  const value: CheckedShoppingState = {
    planId: planIdOf(plan),
    weekKey: shoppingWeekKey(now, weekStartsOn),
    keys: [...current],
  };
  writeJson(SHOPPING_CHECKED_KEY, value);
}

export function clearChecked(): void {
  storage.delete(SHOPPING_CHECKED_KEY);
}
