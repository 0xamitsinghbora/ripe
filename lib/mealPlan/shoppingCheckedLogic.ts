import type { DietPlan } from "@/shared/plans";

export type CheckedShoppingState = { planId: string; weekKey: string; keys: string[] };

export function planIdOf(plan: DietPlan): string {
  return plan.id ?? String(plan.createdAt ?? "plan");
}

/** Local `YYYY-MM-DD` key for the start of the week containing `now` (Monday start by default). */
export function shoppingWeekKey(now: Date = new Date(), weekStartsOn = 1): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const offset = (d.getDay() - weekStartsOn + 7) % 7;
  d.setDate(d.getDate() - offset);
  const year = String(d.getFullYear());
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function readCheckedState(
  raw: string | undefined,
  plan: DietPlan,
  now: Date = new Date(),
  weekStartsOn = 1,
): Set<string> {
  if (!raw) return new Set();
  try {
    const checked = JSON.parse(raw) as Partial<CheckedShoppingState> | null;
    const currentWeek = shoppingWeekKey(now, weekStartsOn);
    return checked?.planId === planIdOf(plan) &&
      checked.weekKey === currentWeek &&
      Array.isArray(checked.keys)
      ? new Set(checked.keys)
      : new Set();
  } catch {
    return new Set();
  }
}
