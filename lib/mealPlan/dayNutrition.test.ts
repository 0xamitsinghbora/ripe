import assert from "node:assert/strict";
import { test } from "node:test";
import { planDayNutrition } from "@/shared/plans/dayNutrition";
import type { DietPlanMeal } from "@/shared/plans";

const meal = (foods: DietPlanMeal["foods"]): DietPlanMeal => ({
  name: "Meal",
  foods,
  totalCalories: foods.reduce((s, f) => s + (f.calories ?? 0), 0),
});

void test("planDayNutrition totals measured foods, finds probiotics and scores protein", () => {
  const day = planDayNutrition(
    [
      meal([{ name: "Moong Dal Chilla (Jain Friendly)", grams: 150, macros: { protein: 15, fat: 4.5, carbs: 33 }, calories: 233 }]),
      meal([
        { name: "Soya Keema (Soya Granules Bhurji)", grams: 150, macros: { protein: 25.5, fat: 5.3, carbs: 16.5 }, calories: 216 },
        { name: "Hung Curd (Low-Fat Chakka)", grams: 100, macros: { protein: 10, fat: 1.3, carbs: 4 }, calories: 68 },
      ]),
    ],
    { sex: "female", weightKg: 60, kcal: 1600 }
  );

  assert.equal(day.coverage, 1);
  assert.deepEqual(day.probiotics, ["Hung Curd"]);
  assert.ok(day.fiber > 0);
  assert.deepEqual(day.fiberBand, { min: 22.4, max: 44.8 });
  assert.ok(day.nutrients.iron > 0 && day.nutrients.leucine > 0);
  assert.ok(day.targets.iron?.min);
  assert.ok(day.aminoAcidScore && day.aminoAcidScore.score > 0.8);
});

void test("planDayNutrition reports partial coverage for foods it doesn't know", () => {
  const day = planDayNutrition(
    [
      meal([
        { name: "Hung Curd (Low-Fat Chakka)", grams: 100, macros: { protein: 10, fat: 1.3, carbs: 4 }, calories: 68 },
        { name: "Grandma's mystery curry", grams: 200, macros: { protein: 8, fat: 10, carbs: 20 }, calories: 202 },
      ]),
    ],
    { kcal: 2000 }
  );

  assert.ok(day.coverage > 0.2 && day.coverage < 0.3);
  assert.equal(day.fiber, 0, "unknown food without stated fibre adds none");

  const none = planDayNutrition([], { kcal: 2000 });
  assert.equal(none.coverage, 0);
  assert.equal(none.aminoAcidScore, null);
});

void test("planDayNutrition gives cooking salt, water, tastes and textures", () => {
  const day = planDayNutrition(
    [
      meal([
        { name: "Toor / Arhar Dal Fry", grams: 200, macros: { protein: 14, fat: 6, carbs: 34 }, calories: 246 },
        { name: "Whole Wheat Roti / Phulka", grams: 120, macros: { protein: 11, fat: 4, carbs: 55 }, calories: 300 },
        { name: "Fresh Homemade Dahi (Curd)", grams: 150, macros: { protein: 5, fat: 5, carbs: 7 }, calories: 93 },
      ]),
    ],
    { sex: "female", kcal: 1600, fortified: true }
  );
  // Dal and roti hold little sodium of their own, so most of the 2000 mg is left for salt.
  assert.ok(day.saltGrams >= 4 && day.saltGrams <= 5, `${day.saltGrams} g salt`);
  assert.equal(day.water.target, 2);
  assert.ok(day.water.fromFood > 0.2 && day.water.toDrink < 2);
  assert.ok(day.flavors.length >= 2 && day.textures.length >= 2);
  assert.ok(day.prebiotics.includes("Toor Dal"));
  // The roti's atta and the dal's oil have fortified versions to suggest in India.
  assert.ok(day.gaps.fortified.some((s) => s.staple === "atta" && (s.adds.iron ?? 0) > 0));
  // Prebiotic grams from the dal (GOS) and the roti's wheat (inulin/FOS).
  assert.ok(day.nutrients.inulin > 0 && day.nutrients.gos > 0);
});

void test("planDayNutrition counts iodized salt's iodine only where salt must be iodized", () => {
  const meals = [
    meal([{ name: "Toor / Arhar Dal Fry", grams: 200, macros: { protein: 14, fat: 6, carbs: 34 }, calories: 246 }]),
  ];
  const india = planDayNutrition(meals, { sex: "female", kcal: 1600, fortified: true });
  const elsewhere = planDayNutrition(meals, { sex: "female", kcal: 1600 });
  // 15 µg of iodine per gram of salt (FSSAI's 15 ppm at retail).
  assert.ok(Math.abs(india.nutrients.iodine - elsewhere.nutrients.iodine - india.saltGrams * 15) < 0.01);
  assert.ok(india.nutrients.iodine >= 60);
});

void test("planDayNutrition scales fibre band and prebiotic target when adaptationWeek is active", () => {
  const meals = [
    meal([{ name: "Toor / Arhar Dal Fry", grams: 200, macros: { protein: 14, fat: 6, carbs: 34 }, calories: 246 }]),
  ];
  const week1 = planDayNutrition(meals, { kcal: 2000, adaptationWeek: 1 });
  const week4 = planDayNutrition(meals, { kcal: 2000, adaptationWeek: 4 });
  assert.ok(week1.fiberBand.min < week4.fiberBand.min);
  assert.ok(week1.prebioticTarget < week4.prebioticTarget);
  assert.equal(week4.fiberBand.min, 28);
});
