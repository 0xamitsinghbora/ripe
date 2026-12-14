import type { DietPlan } from "@/shared/plans";
import { parseJson, storage, writeJson } from "../storage/mmkv";

/**
 * Items ticked off the shopping list, under `shopping_checked`. Tied to the plan they were ticked for, so a new plan
 * starts with a clean list.
 */

export const SHOPPING_CHECKED_KEY = "shopping_checked";

type Checked = { planId: string; keys: string[] };

function planIdOf(plan: DietPlan): string {
  return plan.id ?? String(plan.createdAt ?? "plan");
}

export function readChecked(raw: string | undefined, plan: DietPlan): Set<string> {
  const checked = parseJson<Checked | null>(raw, null);
  return checked?.planId === planIdOf(plan) ? new Set(checked.keys) : new Set();
}

export function setChecked(plan: DietPlan, key: string, isChecked: boolean): void {
  setCheckedKeys(plan, [key], isChecked);
}

export function setCheckedKeys(plan: DietPlan, keys: readonly string[], isChecked: boolean): void {
  const current = readChecked(storage.getString(SHOPPING_CHECKED_KEY), plan);
  for (const key of keys) {
    if (isChecked) current.add(key);
    else current.delete(key);
  }
  const value: Checked = { planId: planIdOf(plan), keys: [...current] };
  writeJson(SHOPPING_CHECKED_KEY, value);
}

export function clearChecked(): void {
  storage.delete(SHOPPING_CHECKED_KEY);
}
