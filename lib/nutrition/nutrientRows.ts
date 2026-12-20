import { nutrientsData } from "@/config/nutrientsConfig";
import type { FamilyKey } from "@/lib/ui/tokens";
import type { Nutrients } from "@/shared/domain";
import type { NutrientKind } from "./nutrientStatus";
import { formatInteger } from "@/shared/math";

export type NutrientRow = {
  id: string;
  label: string;
  /** In `unit`. */
  value: number;
  unit: string;
  /** Enough of it, or the most of it. Absent: no daily amount is set. */
  target?: number;
  kind: NutrientKind;
  family?: FamilyKey;
};

export type NutrientGroups = {
  main: NutrientRow[];
  watch: NutrientRow[];
  small: NutrientRow[];
  /** Sugars, fats and amino acids one by one, for those who look. */
  rest: NutrientRow[];
};

export type NutrientTargets = { protein?: number; carbs?: number; fat?: number; fiber?: number };

/** Stored in grams; shown in the row's own unit. */
const SCALE: Record<string, number> = { g: 1, mg: 1000, "µg": 1_000_000, ml: 1, IU: 1 };
/** Sodium is 40% of salt, which is what people know. */
const SALT_PER_SODIUM = 2.5;

const SHOWN_ELSEWHERE = new Set([
  "protein.total",
  "carbs.total",
  "fats.total",
  "carbs.fiber",
  "carbs.sugar",
  "fats.saturated",
  "minerals.sodium",
]);

/**
 * A meal's or a day's nutrients in the order people care about them. Anything
 * without a value is left out: food tables often don't measure it, so "0" would
 * be a guess.
 */
export function nutrientGroups(nutrients: Nutrients, targets: NutrientTargets = {}): NutrientGroups {
  const { carbs, fats, protein, minerals } = nutrients;
  const has = (row: NutrientRow) => row.value > 0;

  const main: NutrientRow[] = [
    { id: "protein", label: "Protein", value: protein.total, unit: "g", target: targets.protein ?? 60, kind: "enough", family: "protein" },
    { id: "carbs", label: "Carbs", value: carbs.total, unit: "g", target: targets.carbs ?? 250, kind: "enough", family: "carbs" },
    { id: "fat", label: "Fat", value: fats.total, unit: "g", target: targets.fat ?? 60, kind: "enough", family: "fat" },
    { id: "fiber", label: "Fibre", value: carbs.fiber, unit: "g", target: targets.fiber ?? 25, kind: "enough", family: "fiber" },
  ];
  const watch: NutrientRow[] = [
    { id: "sugar", label: "Sugar", value: carbs.sugar, unit: "g", target: 50, kind: "limit" },
    { id: "salt", label: "Salt", value: minerals.sodium * SALT_PER_SODIUM, unit: "g", target: 5, kind: "limit" },
    { id: "saturated", label: "Saturated fat", value: fats.saturated, unit: "g", target: 22, kind: "limit" },
  ];

  const small: NutrientRow[] = [];
  const rest: NutrientRow[] = [];
  for (const category of nutrientsData) {
    const values = nutrients[category.id] as Record<string, number | undefined>;
    for (const metric of category.metrics) {
      const id = `${category.id}.${metric.id}`;
      if (SHOWN_ELSEWHERE.has(id)) continue;
      const [low, high] = metric.target ?? [undefined, undefined];
      const row: NutrientRow = {
        id,
        label: metric.label,
        value: (values[metric.id] ?? 0) * (SCALE[metric.unit] ?? 1),
        unit: metric.unit,
        // A range from 0 is a limit; any other is an amount to reach.
        target: low === 0 ? high : low,
        kind: low === 0 ? "limit" : "enough",
      };
      (category.id === "vitamins" || category.id === "minerals" ? small : rest).push(row);
    }
  }
  return { main: main.filter(has), watch: watch.filter(has), small: small.filter(has), rest: rest.filter(has) };
}

/** "28", "4.6", "0.35": enough digits to mean something, no more. */
export function nutrientNumber(value: number): string {
  if (value >= 20) return formatInteger(value);
  return String(Number(value.toFixed(value >= 1 ? 1 : 2)));
}
