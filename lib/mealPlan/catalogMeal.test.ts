import assert from "node:assert/strict";
import { test } from "node:test";
import { catalogPlanMeal, lighterNote, plateGrams, type CatalogRecipe } from "./catalogMeal";

const recipe: CatalogRecipe = {
  id: "crv_1",
  name: "Lighter butter chicken",
  source: "craving_generated",
  averageRating: 0,
  ratingCount: 0,
  prepMinutes: 10,
  cookMinutes: 20,
  ingredients: [
    { name: "Chicken", amount: "150 g" },
    { name: "Milk", amount: "100 ml" },
    { name: "Butter", amount: "1 tsp" },
  ],
  steps: [],
  tips: [],
  nutrition: { calories: 555, macros: { protein: 44, carbs: 16, fat: 35 } },
  usual: { calories: 990, serving: "restaurant plate" },
};

test("plateGrams: weighed ingredients, and a floor for recipes without weights", () => {
  assert.equal(plateGrams(recipe.ingredients), 250);
  assert.equal(plateGrams([{ name: "Salt", amount: "to taste" }]), 150);
});

test("catalogPlanMeal: one dish with the recipe's numbers", () => {
  const meal = catalogPlanMeal(recipe, "dinner");
  assert.equal(meal?.mealType, "dinner");
  assert.equal(meal.totalCalories, 555);
  assert.deepEqual(meal.foods.map((f) => [f.name, f.grams]), [["Lighter butter chicken", 250]]);
  assert.equal(catalogPlanMeal({ ...recipe, nutrition: undefined }, "dinner"), null);
});

test("lighterNote: only when it is lighter", () => {
  assert.equal(lighterNote(recipe), "About 440 kcal less than a restaurant plate.");
  assert.equal(lighterNote({ ...recipe, usual: { calories: 990, serving: "a full plate" } }), "About 440 kcal less than a full plate.");
  assert.equal(lighterNote({ ...recipe, usual: { calories: 560, serving: "bowl" } }), undefined);
  assert.equal(lighterNote({ ...recipe, usual: undefined }), undefined);
});
