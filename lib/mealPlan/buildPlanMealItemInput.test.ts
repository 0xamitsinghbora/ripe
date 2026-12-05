import assert from "node:assert/strict";
import { test } from "node:test";
import buildPlanMealItemInput, {
  mergeFdcNutrientsIntoPlanItem,
} from "@/shared/nutrition/buildPlanMealItemInput";
import type { MealItemInput } from "@/shared/domain";
import type { DietPlanMealFood } from "@/shared/plans";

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
    nutrientsPer100g: {
      carbs: { total: 0, net: 0, fiber: 0, sugar: 0 },
      fats: { total: 3.6, saturated: 1.0, monounsaturated: 1.2, polyunsaturated: 0.8, trans: 0, cholesterol: 0.085 },
      protein: { total: 31, leucine: 2.3, isoleucine: 1.6, valine: 1.5, tryptophan: 0.36 },
      vitamins: { a: 0.00001, b12: 0.0000003, b9: 0.000004, c: 0, d: 0.1, e: 0.0003, k: 0 },
      minerals: { sodium: 0.074, potassium: 0.256, magnesium: 0.029, calcium: 0.015, iron: 0.001, zinc: 0.001 },
      other: { water: 65, caffeine: 0, alcohol: 0 },
    },
  };

  const merged = mergeFdcNutrientsIntoPlanItem(localItem, [fdcItem]);

  assert.equal(merged.macrosPer100g.calories, localItem.macrosPer100g.calories);
  assert.equal(merged.macrosPer100g.protein, localItem.macrosPer100g.protein);
  assert.equal(merged.microsPer100g.score, 84);
  assert.equal(merged.nutrientsPer100g.protein.leucine, 2.3);
  assert.equal(merged.nutrientsPer100g.fats.saturated, 1.0);
  assert.equal(merged.nutrientsPer100g.vitamins.b12, 0.0000003);
  assert.equal(merged.nutrientsPer100g.minerals.potassium, 0.256);
});
