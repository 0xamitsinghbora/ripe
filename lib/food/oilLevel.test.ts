import assert from "node:assert/strict";
import { test } from "node:test";
import type { MealItem } from "../../shared/domain";
import { emptyNutrients } from "../../shared/nutrition/nutrientShape";
import { hasOilChoice, OIL_FAT_DELTA_G, withOilLevel } from "./oilLevel";

type OilItem = Pick<MealItem, "macrosPer100g" | "nutrientsPer100g" | "oil">;

function dal(): OilItem {
  const nutrients = emptyNutrients();
  nutrients.fats = { ...nutrients.fats, total: 6, saturated: 2, monounsaturated: 2.5, polyunsaturated: 1.5 };
  return { macrosPer100g: { calories: 110, protein: 6, fat: 6, carbs: 13 }, nutrientsPer100g: nutrients };
}

void test("curries, dals, sabzis, parathas and stir-fries get the pill; drinks, chaat and plain foods don't (ISS-040)", () => {
  for (const name of ["Dal makhani", "Biryani with chicken", "Paneer butter masala", "Chole", "Aloo gobi sabzi", "Aloo paratha", "Veg fried rice", "Egg bhurji"]) {
    assert.ok(hasOilChoice(name), name);
  }
  for (const name of ["Masala chai", "Banana", "Naan", "Sprouted moong chaat", "Roasted chana", "Coffee, brewed", "Curd"]) {
    assert.ok(!hasOilChoice(name), name);
  }
});

void test("heavy adds fat and its calories, light takes some off, medium restores the table numbers", () => {
  const medium = dal();

  const heavy = withOilLevel(medium, "heavy");
  assert.equal(heavy.oil?.level, "heavy");
  assert.equal(heavy.macrosPer100g.fat, 6 + OIL_FAT_DELTA_G.heavy);
  assert.equal(heavy.macrosPer100g.calories, 110 + OIL_FAT_DELTA_G.heavy * 9);
  assert.equal(heavy.nutrientsPer100g.fats.total, 6 + OIL_FAT_DELTA_G.heavy);
  assert.equal(heavy.macrosPer100g.protein, 6);
  assert.equal(withOilLevel(heavy, "heavy"), heavy, "asking twice changes nothing");

  const light = withOilLevel(heavy, "light");
  assert.equal(light.oil?.level, "light");
  assert.equal(light.macrosPer100g.fat, 6 + OIL_FAT_DELTA_G.light);

  const back = withOilLevel(light, "medium");
  assert.equal(back.oil, undefined);
  assert.deepEqual(back.macrosPer100g, medium.macrosPer100g);
  assert.equal(back.nutrientsPer100g.fats.total, 6);
  assert.equal(back.nutrientsPer100g.fats.saturated, 2);
});

void test("light never takes fat below zero, and undoing it on a lean dish is still exact", () => {
  const lean = dal();
  lean.macrosPer100g = { ...lean.macrosPer100g, fat: 1.5 };
  const light = withOilLevel(lean, "light");
  assert.equal(light.macrosPer100g.fat, 0);
  assert.equal(light.macrosPer100g.calories, 110 - 1.5 * 9);
  assert.deepEqual(withOilLevel(light, "medium").macrosPer100g, lean.macrosPer100g);
  assert.equal(withOilLevel(light, "heavy").macrosPer100g.fat, 1.5 + OIL_FAT_DELTA_G.heavy);
});
