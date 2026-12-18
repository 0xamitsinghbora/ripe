import { normalizeName } from "@/shared/math";

type Food = { name: string; grams: number; macrosPer100g: { calories: number } };

export type CorrectionRow = {
  name: string;
  /** Absent when the correction added the food. */
  before?: { grams: number; kcal: number };
  /** Absent when the correction removed the food. */
  after?: { grams: number; kcal: number };
};

export type CorrectionDiff = {
  /** Only the foods that changed, in the new meal's order, removed ones last. */
  rows: CorrectionRow[];
  totalBefore: number;
  totalAfter: number;
};

const kcalOf = (f: Food) => Math.round((f.macrosPer100g.calories * f.grams) / 100);
const summary = (f: Food) => ({ grams: Math.round(f.grams), kcal: kcalOf(f) });

/**
 * What a "fix this meal" correction would change, for the preview shown
 * before anything is saved: "Roti 240 → 300", "Jeera rice 210 → 315".
 * Foods are matched by name; a change under 1 g and 1 kcal is no change.
 */
export function correctionDiff(before: readonly Food[], after: readonly Food[]): CorrectionDiff {
  const remaining = new Map<string, Food[]>();
  for (const f of before) {
    const key = normalizeName(f.name);
    remaining.set(key, [...(remaining.get(key) ?? []), f]);
  }

  const rows: CorrectionRow[] = [];
  for (const f of after) {
    const key = normalizeName(f.name);
    const match = remaining.get(key)?.shift();
    const next = summary(f);
    if (!match) {
      rows.push({ name: f.name, after: next });
      continue;
    }
    const prev = summary(match);
    if (Math.abs(prev.grams - next.grams) >= 1 || Math.abs(prev.kcal - next.kcal) >= 1) {
      rows.push({ name: f.name, before: prev, after: next });
    }
  }
  for (const left of remaining.values()) {
    for (const f of left) rows.push({ name: f.name, before: summary(f) });
  }

  return {
    rows,
    totalBefore: before.reduce((s, f) => s + kcalOf(f), 0),
    totalAfter: after.reduce((s, f) => s + kcalOf(f), 0),
  };
}
