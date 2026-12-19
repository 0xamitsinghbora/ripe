import assert from "node:assert/strict";
import { test } from "node:test";
import type { MealItemInput } from "@/shared/domain";
import { basketLabel, basketName, foodPick, matchingPicks, mealPick } from "./quickPicks";

const item = (name: string, grams: number, calories: number) =>
  ({ name, grams, macrosPer100g: { calories, protein: 0, carbs: 0, fat: 0 } }) as MealItemInput;

const rice = foodPick(item("Cooked rice", 200, 130));
const dal = foodPick(item("Dal tadka", 200, 90));
const thali = mealPick("recipe:1", "Office thali", "2 foods", [item("a", 100, 300), item("b", 100, 350)], "1");

test("foodPick and mealPick: calories for the portion", () => {
  assert.equal(rice.kcal, 260);
  assert.equal(rice.meta, "200 g");
  assert.equal(thali.kcal, 650);
  assert.equal(thali.recipeId, "1");
});

test("matchingPicks: every word, any case, each food once", () => {
  assert.deepEqual(matchingPicks([rice, dal, rice], "RICE coo").map((p) => p.name), ["Cooked rice"]);
  assert.equal(matchingPicks([rice, dal, rice], "  ").length, 2);
  assert.deepEqual(matchingPicks([rice, dal], "pizza"), []);
});

test("basketLabel", () => {
  assert.equal(basketLabel([]), "Add");
  assert.equal(basketLabel([rice]), "Add 1 food · 260 kcal");
  assert.equal(basketLabel([rice, dal, thali]), "Add 3 foods · 1,090 kcal");
});

test("basketName", () => {
  assert.equal(basketName([rice]), "Cooked rice");
  assert.equal(basketName([rice, dal]), "Cooked rice and Dal tadka");
  assert.equal(basketName([rice, dal, thali]), "Cooked rice, Dal tadka and 1 more");
});
