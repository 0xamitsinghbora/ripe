import assert from "node:assert/strict";
import { test } from "node:test";
import buildPlanMealItemInput, {
  hasMeasuredPlanNutrients,
  mergeFdcNutrientsIntoPlanItem,
} from "@/shared/nutrition/buildPlanMealItemInput";
import getFoodNutrients from "@/shared/nutrition/getFoodNutrients";
import { fillMissingAminoAcids } from "@/shared/nutrition/estimateAminoAcids";
import type { MealItemInput, Nutrients } from "@/shared/domain";
import { addNutrients, completeNutrients, emptyNutrients, isIncomplete } from "@/shared/nutrition/nutrientShape";
import type { DietPlanMealFood } from "@/shared/plans";

/** A full `Nutrients` with the given fields set and every other field 0. */
function withNutrients(fields: { [C in keyof Nutrients]?: Partial<Nutrients[C]> }): Nutrients {
  const out = emptyNutrients();
  for (const [category, values] of Object.entries(fields)) Object.assign(out[category as keyof Nutrients], values);
  return out;
}

void test("buildPlanMealItemInput populates quality score, micros, fat/protein subgroups, and richIn nutrients", () => {
  const food: DietPlanMealFood = {
    name: "Boiled Eggs (Desi / Farm)",
    grams: 120,
    macros: { protein: 15.6, fat: 13.2, carbs: 1.3 },
    calories: 186,
  };

  const item = buildPlanMealItemInput(food, "item-1");

  assert.equal(item.grams, 120);
  assert.ok(item.microsPer100g.score >= 1 && item.microsPer100g.score <= 100);
  assert.equal(item.microsPer100g.sugar, 1.1);
  // 125 mg sodium per 100g -> 0.125 g per 100g
  assert.equal(item.microsPer100g.sodium, 0.125);
  assert.equal(item.nutrientsPer100g.minerals.sodium, 0.125);
  // Measured (USDA SR Legacy hard-boiled egg, scaled to this egg's 11 g fat), not estimated from macros.
  assert.ok(Math.abs(item.nutrientsPer100g.fats.saturated - 3.39) < 0.01, String(item.nutrientsPer100g.fats.saturated));
  assert.ok(Math.abs(item.nutrientsPer100g.vitamins.b12 - 1.11e-6) < 0.05e-6, String(item.nutrientsPer100g.vitamins.b12));
  assert.ok(item.nutrientsPer100g.fats.monounsaturated > 0);
  assert.ok(item.nutrientsPer100g.fats.polyunsaturated > 0);
  assert.ok(item.nutrientsPer100g.fats.cholesterol > 0);
  assert.ok(item.nutrientsPer100g.protein.leucine > 0);
  assert.ok(item.nutrientsPer100g.protein.isoleucine > 0);
  assert.ok(item.nutrientsPer100g.protein.valine > 0);
  assert.ok(item.nutrientsPer100g.protein.tryptophan > 0);
  assert.ok(item.nutrientsPer100g.vitamins.b12 > 0);
});

void test("buildPlanMealItemInput fuzzy-matches AI-generated regional dish names and computes all subgroups", () => {
  const food: DietPlanMealFood = {
    name: "Multigrain Roti with Soya Chunks",
    grams: 180,
    macros: { protein: 22, fat: 6, carbs: 45 },
    calories: 322,
  };

  const item = buildPlanMealItemInput(food, "item-2");

  assert.ok(item.microsPer100g.score >= 1 && item.microsPer100g.score <= 100);
  assert.ok(item.microsPer100g.fiber > 0);
  assert.ok(item.nutrientsPer100g.carbs.fiber > 0);
  assert.ok(item.nutrientsPer100g.fats.saturated > 0);
  assert.ok(item.nutrientsPer100g.fats.monounsaturated > 0);
  assert.ok(item.nutrientsPer100g.protein.leucine > 0);
  assert.ok(item.nutrientsPer100g.minerals.iron > 0);
});

void test("buildPlanMealItemInput falls back cleanly for unknown foods without fiber", () => {
  const food: DietPlanMealFood = {
    name: "Custom Homemade Bowl",
    grams: 200,
    macros: { protein: 24, fat: 8, carbs: 40 },
    calories: 328,
  };

  const item = buildPlanMealItemInput(food, "item-3");

  assert.equal(item.grams, 200);
  assert.ok(item.microsPer100g.score >= 1 && item.microsPer100g.score <= 100);
  assert.ok(item.microsPer100g.fiber > 0);
  assert.ok(item.microsPer100g.sugar > 0);
  assert.ok(item.nutrientsPer100g.protein.leucine > 0);
  assert.ok(item.nutrientsPer100g.fats.saturated > 0);
  assert.equal(item.macrosPer100g.calories, 164);
});

void test("a logged plan meal has exactly the calories the plan shows", () => {
  // Portions whose per-100 g calories aren't whole numbers.
  const foods = [
    { name: "Whole Wheat Roti / Phulka", grams: 120, macros: { protein: 11.8, fat: 4.4, carbs: 55.2 }, calories: 307 },
    { name: "Toor / Arhar Dal Fry", grams: 185, macros: { protein: 13.3, fat: 6.1, carbs: 29.6 }, calories: 227 },
    { name: "Custom Side", grams: 333, macros: { protein: 3, fat: 1, carbs: 10 }, calories: 61 },
  ];
  const logged = foods
    .map((food, i) => buildPlanMealItemInput(food, `f${i}`))
    .reduce((sum, item) => sum + (item.macrosPer100g.calories * item.grams) / 100, 0);
  assert.equal(Math.round(logged), 307 + 227 + 61);
});

void test("mergeFdcNutrientsIntoPlanItem keeps planned macros while merging FDC vitamins, minerals, and amino acids", () => {
  const localItem = buildPlanMealItemInput(
    {
      name: "Grilled Chicken Breast",
      grams: 150,
      macros: { protein: 45, fat: 5, carbs: 0 },
      calories: 225,
    },
    "item-4"
  );

  const fdcItem: MealItemInput = {
    foodIdentity: { source: "fdc", id: 2705967, dataType: "Survey" },
    name: { en: "Chicken breast, grilled" },
    grams: 150,
    macrosPer100g: { calories: 165, protein: 31, fat: 3.6, carbs: 0 },
    microsPer100g: { score: 84, fiber: 0, sugar: 0, sodium: 0.074 },
    nutrientsPer100g: withNutrients({
      carbs: { total: 0, net: 0, fiber: 0, sugar: 0 },
      fats: { total: 3.6, saturated: 1.0, monounsaturated: 1.2, polyunsaturated: 0.8, trans: 0, cholesterol: 0.085 },
      protein: { total: 31, leucine: 2.3, isoleucine: 1.6, valine: 1.5, tryptophan: 0.36, lysine: 2.6 },
      vitamins: { a: 0.00001, b12: 0.0000003, b9: 0.000004, c: 0, d: 0.1, e: 0.0003, k: 0, b3: 0.0137 },
      minerals: { sodium: 0.074, potassium: 0.256, magnesium: 0.029, calcium: 0.015, iron: 0.001, zinc: 0.001, selenium: 0.0000276 },
      other: { water: 65, caffeine: 0, alcohol: 0 },
    }),
  };

  const merged = mergeFdcNutrientsIntoPlanItem(localItem, [fdcItem]);

  assert.equal(merged.macrosPer100g.calories, localItem.macrosPer100g.calories);
  assert.equal(merged.macrosPer100g.protein, localItem.macrosPer100g.protein);
  assert.equal(merged.microsPer100g.score, 84);
  assert.equal(merged.nutrientsPer100g.protein.leucine, 2.3);
  assert.equal(merged.nutrientsPer100g.fats.saturated, 1.0);
  assert.equal(merged.nutrientsPer100g.vitamins.b12, 0.0000003);
  assert.equal(merged.nutrientsPer100g.minerals.potassium, 0.256);
  assert.equal(merged.nutrientsPer100g.protein.lysine, 2.6);
  assert.equal(merged.nutrientsPer100g.vitamins.b3, 0.0137);
  assert.equal(merged.nutrientsPer100g.minerals.selenium, 0.0000276);
});

void test("mergeFdcNutrientsIntoPlanItem keeps local amino acids and vitamins when the FDC row lacks them", () => {
  const localItem = buildPlanMealItemInput(
    { name: "Boiled Eggs (Desi / Farm)", grams: 100, macros: { protein: 13, fat: 11, carbs: 1 }, calories: 155 },
    "item-5"
  );
  const fdcItem: MealItemInput = {
    foodIdentity: { source: "fdc", id: 1, dataType: "Survey" },
    name: { en: "Egg, boiled" },
    grams: 100,
    macrosPer100g: { calories: 155, protein: 13, fat: 11, carbs: 1 },
    microsPer100g: { score: 70, fiber: 0, sugar: 0, sodium: 0.12 },
    nutrientsPer100g: withNutrients({
      carbs: { total: 1, net: 1, fiber: 0, sugar: 0 },
      fats: { total: 11, saturated: 3, monounsaturated: 4, polyunsaturated: 1.5, trans: 0, cholesterol: 0.37 },
      protein: { total: 13 },
      minerals: { sodium: 0.12, potassium: 0.12, magnesium: 0.01, calcium: 0.05, iron: 0.0012, zinc: 0.001 },
      other: { water: 75, caffeine: 0, alcohol: 0 },
    }),
  };

  const merged = mergeFdcNutrientsIntoPlanItem(localItem, [fdcItem]);

  assert.equal(merged.nutrientsPer100g.protein.leucine, localItem.nutrientsPer100g.protein.leucine);
  assert.ok(merged.nutrientsPer100g.protein.leucine > 0);
  assert.equal(merged.nutrientsPer100g.protein.lysine, localItem.nutrientsPer100g.protein.lysine);
  assert.ok(merged.nutrientsPer100g.protein.lysine > 0);
  assert.equal(merged.nutrientsPer100g.vitamins.b2, localItem.nutrientsPer100g.vitamins.b2);
  assert.ok(merged.nutrientsPer100g.vitamins.b2 > 0);
  assert.equal(merged.nutrientsPer100g.vitamins.b12, localItem.nutrientsPer100g.vitamins.b12);
  assert.equal(merged.nutrientsPer100g.fats.saturated, 3);
});

void test("hasMeasuredPlanNutrients is true for plan foods with USDA data, false for unknown dishes", () => {
  assert.equal(hasMeasuredPlanNutrients("Boiled Eggs (Desi / Farm)"), true);
  assert.equal(hasMeasuredPlanNutrients("Custom Homemade Bowl"), false);
});

void test("getFoodNutrients estimates amino acids from protein when the food has none measured", () => {
  const nutrients = getFoodNutrients({
    identity: { source: "manual", id: "estimate:rajma chawal" },
    name: { en: "Rajma chawal" },
    macroNutrients: { protein: 6, fat: 3, carbs: 25 },
    nutrients: { protein: 6, totalLipidFat: 3, carbohydrateByDifference: 25 },
  });
  assert.ok(Math.abs(nutrients.protein.leucine - 0.468) < 1e-6);
  assert.ok(nutrients.protein.tryptophan > 0);
  assert.ok(Math.abs(nutrients.protein.lysine - 0.3) < 1e-6);
  assert.ok(nutrients.protein.methionine > 0);

  const measured = getFoodNutrients({
    identity: { source: "manual", id: "x" },
    name: { en: "x" },
    macroNutrients: { protein: 10, fat: 0, carbs: 0 },
    nutrients: { protein: 10, leucine: 0.9 },
  });
  assert.equal(measured.protein.leucine, 0.9);
});

void test("fillMissingAminoAcids fills when nothing was measured, and amino acids the breakdown lacks", () => {
  const zeros = completeNutrients(emptyNutrients()).protein;
  const filled = fillMissingAminoAcids({ ...zeros, total: 20 });
  assert.ok(filled.leucine > 1.5);
  assert.ok(filled.lysine > 0.9);

  const partial = { ...zeros, total: 20, leucine: 1 };
  assert.equal(fillMissingAminoAcids(partial), partial);
  const noProtein = { ...zeros };
  assert.equal(fillMissingAminoAcids(noProtein), noProtein);

  // Saved when only four amino acids were tracked: the measured four stay, the rest are estimated.
  const old = fillMissingAminoAcids({ total: 20, leucine: 1, isoleucine: 0.5, valine: 0.6, tryptophan: 0.1 });
  assert.equal(old.leucine, 1);
  assert.ok(Math.abs(old.lysine - 1) < 1e-9);
  assert.ok(old.methionine > 0);
});

void test("completeNutrients fills fields an item saved before them lacks, and keeps complete ones as they are", () => {
  const saved = {
    carbs: { total: 30, net: 27, fiber: 3, sugar: 2 },
    fats: { total: 5, saturated: 1, monounsaturated: 2, polyunsaturated: 1.5, trans: 0, cholesterol: 0 },
    protein: { total: 10, leucine: 0.8, isoleucine: 0.4, valine: 0.5, tryptophan: 0.1 },
    vitamins: { a: 0, b12: 0, b9: 0.00005, c: 0, d: 0, e: 0, k: 0 },
    minerals: { sodium: 0.2, potassium: 0.3, magnesium: 0.05, calcium: 0.04, iron: 0.002, zinc: 0.001 },
    other: { water: 50, caffeine: 0, alcohol: 0 },
  } as unknown as Nutrients;
  assert.ok(isIncomplete(saved));

  const complete = completeNutrients(saved);
  assert.equal(isIncomplete(complete), false);
  assert.equal(complete.protein.leucine, 0.8);
  assert.ok(Math.abs(complete.protein.lysine - 0.5) < 1e-9);
  assert.equal(complete.vitamins.b9, 0.00005);
  assert.equal(complete.vitamins.b1, 0);
  assert.equal(complete.minerals.selenium, 0);
  assert.equal(complete.carbs.starch, 0);
  assert.equal(completeNutrients(complete), complete);

  // Totals over old and new items don't turn into NaN.
  const total = addNutrients(complete, saved, 2);
  assert.equal(total.minerals.selenium, 0);
  assert.equal(total.protein.leucine, 0.8 * 3);
});
