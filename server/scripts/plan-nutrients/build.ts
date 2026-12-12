/**
 * Builds shared/plans/foodNutrients.ts: the tracked nutrients (fatty acids,
 * amino acids, vitamins, minerals) of every plan food, per 100 g.
 *
 *   npm run plan-nutrients:build            (reads ../fdc-data, the SR Legacy zip)
 *
 * Each food is a recipe of SR Legacy ingredients (recipes.ts). The food's own
 * macros stay the truth, since the meal engine sizes portions with them, so
 * the recipe's values are scaled to match:
 *
 * - amino acids by the food's protein over the recipe's,
 * - fatty acids and cholesterol by the food's fat over the recipe's,
 * - sugars by the food's carbs over the recipe's,
 * - vitamins and minerals by the food's grams of protein + carbs + fat over
 *   the recipe's (a denser food packs more of everything), within 0.5-2x,
 * - caffeine and water as the recipe has them.
 *
 * Starch is the food's carbs less its fibre and sugars (SR Legacy measures
 * starch for under half its foods). Added sugar is the sugar of the recipe's
 * sweeteners. Sodium is the ingredients' own, without cooking salt.
 *
 * It also writes FORTIFIABLE: grams of oil, milk, wheat flour and rice per
 * 100 g of each food, so the app can count what fortified (+F) versions add.
 *
 * And shared/plans/foodGroceries.ts: what to buy per 100 g of each food
 * (groceries.ts), for the shopping list (ISS-037).
 *
 * The report lists recipes that stray from their food, so they can be fixed.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import * as DATABASES from "../../../shared/plans/regionalDatabases";
import type { FoodTemplate } from "../../../shared/plans/regionalDatabases";
import { PLAN_NUTRIENT_KEYS, PLAN_NUTRIENTS, type PlanNutrientKey } from "../../../shared/plans/nutrients";
import { OVERRIDES, RECIPES, STAND_INS, UNSALTED } from "./recipes";
import { GROCERIES } from "./groceries";
import { EXTRA_KEYS, extrasOf, type ExtraNutrients } from "./extras";
import { loadFoundation, loadSrLegacy, PLAN_NUTRIENT_IDS, type SrFood } from "./srLegacy";

const OUT = path.join("..", "shared", "plans", "foodNutrients.ts");
const GROCERIES_OUT = path.join("..", "shared", "plans", "foodGroceries.ts");
const CACHE = process.argv[2] ?? path.join("..", "fdc-data");

type Totals = Record<keyof typeof PLAN_NUTRIENT_IDS, number>;

/** Ingredients whose sugar counts as added. */
const SWEETENER = /^(Sugars?,|Honey|Syrups?,|Molasses|Jaggery)/;

/** What a fortified (+F) staple adds: the ingredients that count as each. */
const FORTIFIABLE_KINDS = {
  oil: (d: string) => d.startsWith("Oil,"),
  milk: (d: string) => d.startsWith("Milk,") && !/dry|powder|condensed|evaporated/i.test(d),
  atta: (d: string) => d.startsWith("Wheat flour"),
  rice: (d: string) => /^Rice, (white|brown)/.test(d),
} as const;
type FortifiableKind = keyof typeof FORTIFIABLE_KINDS;

function main() {
  return Promise.all([loadSrLegacy(CACHE), loadFoundation(CACHE)]).then(([sr, foundation]) => {
    for (const [description, { from, sodium }] of Object.entries(UNSALTED)) {
      const base = sr.get(from);
      if (!base) throw new Error(`Not an SR Legacy food (UNSALTED): "${from}"`);
      sr.set(description, { ...base, description, nutrients: { ...base.nutrients, sodium } });
      // Values the base borrows (queso blanco's amino acids), the copy borrows too.
      if (STAND_INS[from] && !STAND_INS[description]) STAND_INS[description] = STAND_INS[from];
    }
    const foods = new Map<string, FoodTemplate>();
    for (const [key, list] of Object.entries(DATABASES)) {
      if (key.endsWith("_FOOD_DATABASE")) for (const f of list as FoodTemplate[]) foods.set(f.name, f);
    }

    const missing = [...foods.keys()].filter((n) => !Object.hasOwn(RECIPES, n));
    const extra = Object.keys(RECIPES).filter((n) => !foods.has(n));
    if (missing.length || extra.length) {
      throw new Error(`Recipes out of step with the food databases.\n missing: ${missing.join("; ")}\n unknown: ${extra.join("; ")}`);
    }

    const unbought = [...new Set(Object.values(RECIPES).flatMap((r) => r.map(([i]) => i)))].filter((i) => !Object.hasOwn(GROCERIES, i));
    if (unbought.length) throw new Error(`Ingredients missing from groceries.ts:\n ${unbought.join("\n ")}`);

    const rows: string[] = [];
    const groceryRows: string[] = [];
    const fortifiable: string[] = [];
    const report: string[] = [];
    const sodiumReport: string[] = [];
    for (const name of [...foods.keys()].sort()) {
      const food = foods.get(name)!;
      const { totals, gaps, addedSugar, kinds, extras } = recipeTotals(RECIPES[name], sr, foundation);
      const m = food.macrosPer100g;
      const ratio = (mine: number, theirs: number) => (theirs > 0.05 ? mine / theirs : mine > 0.05 ? NaN : 1);
      const proteinScale = ratio(m.protein, totals.protein);
      const fatScale = ratio(m.fat, totals.fat);
      const massScale = clamp(ratio(m.protein + m.carbs + m.fat, totals.protein + totals.carbs + totals.fat), 0.5, 2);
      const carbScale = clamp(ratio(m.carbs, totals.carbs), 0.25, 4);

      const values: Partial<Record<PlanNutrientKey, number>> = {};
      const derived = new Set<string>([...EXTRA_KEYS, "addedSugar", "starch"]);
      for (const key of PLAN_NUTRIENT_KEYS) {
        if (derived.has(key)) continue;
        if (!(key in totals)) throw new Error(`No source for ${key}`);
        const group = PLAN_NUTRIENTS[key].group;
        const scale =
          group === "aminoAcids" ? proteinScale : group === "fats" ? fatScale : group === "carbs" ? carbScale : group === "other" ? 1 : massScale;
        const v = totals[key as keyof Totals] * (Number.isFinite(scale) ? scale : 0);
        values[key] = Number(v.toPrecision(3));
      }
      const sugar = Math.min(values.sugar ?? 0, m.carbs);
      values.sugar = Number(sugar.toPrecision(3));
      values.addedSugar = Number(Math.min(sugar, addedSugar * carbScale).toPrecision(3));
      values.starch = Number(Math.max(0, m.carbs - food.profile.fiber - sugar).toPrecision(3));
      // The six sugars follow the food's carbs, and never add up past its total.
      const sugarParts = (["sucrose", "glucose", "fructose", "lactose", "maltose", "galactose"] as const).map((k) => extras[k] * carbScale);
      const partsSum = sugarParts.reduce((a, b) => a + b, 0);
      const fit = partsSum > sugar && partsSum > 0 ? sugar / partsSum : 1;
      (["sucrose", "glucose", "fructose", "lactose", "maltose", "galactose"] as const).forEach((k, i) => {
        values[k] = Number((sugarParts[i] * fit).toPrecision(3));
      });
      // Fibre fractions split the food's own fibre (its profile) in the recipe's proportions.
      const fractions = extras.solubleFiber + extras.insolubleFiber;
      const solubleShare = fractions > 0 ? extras.solubleFiber / fractions : 0.3;
      values.solubleFiber = Number((food.profile.fiber * solubleShare).toPrecision(3));
      values.insolubleFiber = Number((food.profile.fiber * (1 - solubleShare)).toPrecision(3));
      for (const k of ["inulin", "gos", "resistantStarch", "betaGlucan"] as const) values[k] = Number((extras[k] * carbScale).toPrecision(3));
      values.iodine = Number((extras.iodine * massScale).toPrecision(3));
      // Brined and fermented vegetables (kanji, toursi) can't be made without their
      // salt, unlike a curry, so theirs counts as the food's own.
      if (food.category === "veg" && food.profile.gut.includes("probiotic")) {
        values.sodium = Math.max(values.sodium ?? 0, food.profile.sodium);
      }
      const ordered = Object.fromEntries(PLAN_NUTRIENT_KEYS.map((k) => [k, values[k]]));
      rows.push(`  ${JSON.stringify(name)}: ${JSON.stringify(ordered)},`);
      groceryRows.push(`  ${JSON.stringify(name)}: ${JSON.stringify(groceriesOf(RECIPES[name]))},`);
      const fortified = Object.entries(kinds).filter(([, g]) => g >= 0.5);
      if (fortified.length) {
        fortifiable.push(`  ${JSON.stringify(name)}: ${JSON.stringify(Object.fromEntries(fortified.map(([k, g]) => [k, Math.round(g)])))},`);
      }
      sodiumReport.push(`  ${String(Math.round(values.sodium ?? 0)).padStart(5)} vs ${String(food.profile.sodium).padStart(4)}  ${name}`);

      const notes: string[] = [];
      if (!Number.isFinite(proteinScale) || Math.abs(Math.log(proteinScale)) > Math.log(1.35)) notes.push(`protein x${proteinScale.toFixed(2)}`);
      if (m.fat >= 1 && (!Number.isFinite(fatScale) || Math.abs(Math.log(fatScale)) > Math.log(1.6))) notes.push(`fat x${fatScale.toFixed(2)}`);
      if (Math.abs(Math.log(massScale)) > Math.log(1.3)) notes.push(`mass x${massScale.toFixed(2)}`);
      if (food.profile.fiber > 1 && Math.abs(totals.fiber - food.profile.fiber) / food.profile.fiber > 0.5) {
        notes.push(`fibre ${totals.fiber.toFixed(1)} vs profile ${food.profile.fiber}`);
      }
      if (gaps.length) notes.push(`no SR value: ${gaps.join(", ")}`);
      if (notes.length) report.push(`  ${name}: ${notes.join("; ")}`);
    }

    writeFileSync(
      OUT,
      `/**
 * GENERATED by server/scripts/plan-nutrients/build.ts from USDA SR Legacy
 * (2018-04), Foundation Foods (2026-04), server/scripts/plan-nutrients/extras.ts
 * and server/scripts/plan-nutrients/recipes.ts. Do not edit by
 * hand: change a recipe and rebuild (npm run plan-nutrients:build in server/).
 *
 * Tracked nutrients per 100 g of each plan food, in the units of
 * PLAN_NUTRIENTS (shared/plans/nutrients.ts), keyed by FoodTemplate.name.
 */
import type { PlanNutrients } from "./nutrients";

export const FOOD_NUTRIENTS: Record<string, PlanNutrients> = {
${rows.join("\n")}
};

/** Grams of oil, milk, wheat flour (atta) and cooked rice per 100 g of a food, for its fortified (+F) version. */
export const FORTIFIABLE: Record<string, Partial<Record<"oil" | "milk" | "atta" | "rice", number>>> = {
${fortifiable.join("\n")}
};
`
    );
    writeFileSync(
      GROCERIES_OUT,
      `/**
 * GENERATED by server/scripts/plan-nutrients/build.ts from
 * server/scripts/plan-nutrients/recipes.ts and groceries.ts. Do not edit by
 * hand: change a recipe or grocery and rebuild (npm run plan-nutrients:build
 * in server/).
 *
 * What to buy for 100 g of each plan food as served, keyed by
 * FoodTemplate.name: [grocery, aisle, grams]. Cooked rice and dal are
 * counted as dry rice and dal, cooked chicken as raw (ISS-037).
 */
import type { FoodAisle } from "../plans";

export type FoodGrocery = [name: string, aisle: FoodAisle, grams: number];

export const FOOD_GROCERIES: Record<string, FoodGrocery[]> = {
${groceryRows.join("\n")}
};
`
    );
    console.log(`Wrote ${rows.length} foods to ${OUT} and ${GROCERIES_OUT}`);
    if (process.env.SODIUM_REPORT) console.log(`\nSodium, ingredients vs profile (mg/100 g):\n${sodiumReport.join("\n")}`);
    if (report.length) console.log(`\nRecipes to check (${report.length}):\n${report.join("\n")}`);
  });
}

/**
 * A recipe's nutrients per 100 g, the tracked nutrients some heavy ingredient
 * had no value for, its sweeteners' sugar, and its grams of fortifiable staples.
 */
function recipeTotals(
  recipe: [string, number][],
  sr: Map<string, SrFood>,
  foundation: Map<string, SrFood>
): { totals: Totals; gaps: string[]; addedSugar: number; kinds: Record<FortifiableKind, number>; extras: ExtraNutrients } {
  const extras = Object.fromEntries(EXTRA_KEYS.map((k) => [k, 0])) as ExtraNutrients;
  const totals = Object.fromEntries(Object.keys(PLAN_NUTRIENT_IDS).map((k) => [k, 0])) as Totals;
  const grams = recipe.reduce((sum, [, g]) => sum + g, 0);
  const gaps = new Set<string>();
  let addedSugar = 0;
  const kinds: Record<FortifiableKind, number> = { oil: 0, milk: 0, atta: 0, rice: 0 };
  for (const [ingredient, g] of recipe) {
    const share = g / grams;
    if (ingredient === "water") {
      totals.water += 100 * share;
      continue;
    }
    const food = sr.get(ingredient);
    if (!food) throw new Error(`Not an SR Legacy food: "${ingredient}"`);
    if (SWEETENER.test(ingredient)) addedSugar += (food.nutrients.sugar ?? 0) * share;
    const more = extrasOf(food, sr, foundation);
    for (const k of EXTRA_KEYS) extras[k] += more[k] * share;
    for (const kind of Object.keys(kinds) as FortifiableKind[]) if (FORTIFIABLE_KINDS[kind](ingredient)) kinds[kind] += 100 * share;
    for (const key of Object.keys(totals) as (keyof Totals)[]) {
      const v = valueOf(food, key, sr);
      if (v === undefined) {
        // Only worth reporting when the ingredient matters for that nutrient.
        const often = key === "epa" || key === "dha" || key === "trans" || key === "vitD" || key === "caffeine" || key === "sugar";
        if (share >= 0.3 && !often) gaps.add(`${key} (${ingredient.split(",")[0]})`);
        continue;
      }
      totals[key] += v * share;
    }
  }
  return { totals, gaps: [...gaps], addedSugar, kinds, extras };
}

/** A recipe's groceries per 100 g served, same-named ones summed, biggest first. */
function groceriesOf(recipe: [string, number][]): [string, string, number][] {
  const grams = recipe.reduce((sum, [, g]) => sum + g, 0);
  const totals = new Map<string, [string, string, number]>();
  for (const [ingredient, g] of recipe) {
    const grocery = GROCERIES[ingredient];
    if (!grocery) continue;
    const amount = (100 * g * (grocery.raw ?? 1)) / grams;
    const current = totals.get(grocery.name);
    if (current) current[2] += amount;
    else totals.set(grocery.name, [grocery.name, grocery.aisle, amount]);
  }
  return [...totals.values()]
    .map(([n, aisle, amount]): [string, string, number] => [n, aisle, Number(amount.toPrecision(3))])
    .sort((a, b) => b[2] - a[2]);
}

const MACROS = new Set<string>(["protein", "fat", "carbs", "fiber"]);

/** A food's value for a nutrient, or its stand-in's (recipes.ts STAND_INS), scaled to the food. */
function valueOf(food: SrFood, key: keyof Totals, sr: Map<string, SrFood>, depth = 0): number | undefined {
  const override: (typeof OVERRIDES)[string] | undefined = OVERRIDES[food.description];
  // A stand-in's water, sodium or caffeine says nothing about this food.
  if (key === "water" || key === "sodium" || key === "caffeine") return food.nutrients[key];
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- OVERRIDES has no entry for most foods
  const overridden = !MACROS.has(key) && override?.groups.includes(PLAN_NUTRIENTS[key as PlanNutrientKey].group);
  const own = overridden ? undefined : food.nutrients[key];
  if (own !== undefined || MACROS.has(key) || depth > 3) return own;
  const standInName = overridden ? override.from : STAND_INS[food.description];
  const standIn = standInName ? sr.get(standInName) : undefined;
  if (!standInName) return undefined;
  if (!standIn) throw new Error(`Not an SR Legacy food (stand-in): "${standInName}"`);
  const theirs = valueOf(standIn, key, sr, depth + 1);
  if (theirs === undefined) return undefined;
  const n = food.nutrients;
  const s = standIn.nutrients;
  const group = PLAN_NUTRIENTS[key as PlanNutrientKey].group;
  const mass = (x: typeof n) => (x.protein ?? 0) + (x.fat ?? 0) + (x.carbs ?? 0);
  const scale =
    group === "aminoAcids"
      ? (n.protein ?? 0) / Math.max(0.01, s.protein ?? 0)
      : group === "fats"
        ? (n.fat ?? 0) / Math.max(0.01, s.fat ?? 0)
        : group === "carbs"
          ? (n.carbs ?? 0) / Math.max(0.01, s.carbs ?? 0)
          : mass(n) / Math.max(0.01, mass(s));
  return theirs * scale;
}

const clamp = (n: number, lo: number, hi: number) => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : 1);

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
