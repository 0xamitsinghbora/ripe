import assert from "node:assert/strict";
import { test } from "node:test";
import { ingredientConflicts, needsIngredientCheck } from "./ingredientConflicts";

void test("a vegetarian is warned about egg and gelatin, not about eggless", () => {
  const found = ingredientConflicts("Refined wheat flour, sugar, egg, gelatine, eggless custard powder", "vegetarian", []);
  assert.deepEqual(found.diet.sort(), ["egg", "gelatine"]);
});

void test("plant milks and butters are not dairy for a vegan", () => {
  const found = ingredientConflicts("Coconut milk, cocoa butter, peanut butter, sugar", "vegan", []);
  assert.deepEqual(found.diet, []);
  const dairy = ingredientConflicts("Sugar, milk solids, buttermilk powder", "vegan", []);
  assert.ok(dairy.diet.includes("milk solids"));
  assert.ok(dairy.diet.includes("buttermilk"));
});

void test("Jain food leaves out onion and garlic; an eggetarian may have egg", () => {
  assert.deepEqual(ingredientConflicts("Potato, onion powder, salt", "jain", []).diet.sort(), ["onion", "potato"]);
  assert.deepEqual(ingredientConflicts("Egg, wheat flour", "eggetarian", []).diet, []);
});

void test("an allergen in the ingredients is a conflict; one only under 'may contain' is a trace", () => {
  const found = ingredientConflicts(
    "Wheat flour (maida), sugar, palm oil. May contain traces of peanuts and soy. Store in a cool place.",
    "none",
    ["gluten", "nuts", "soy"]
  );
  assert.deepEqual(found.allergies, [{ allergy: "gluten", found: ["wheat", "maida"] }]);
  assert.deepEqual(found.traces, ["nuts", "soy"]);
});

void test("maltodextrin is not malt, coconut is not a nut", () => {
  const found = ingredientConflicts("Maltodextrin, desiccated coconut", "none", ["gluten", "nuts"]);
  assert.deepEqual(found.allergies, []);
});

void test("an allergy the app has no list for is matched as typed", () => {
  const found = ingredientConflicts("Sugar, sesame seeds, salt", "none", ["Sesame"]);
  assert.deepEqual(found.allergies, [{ allergy: "sesame", found: ["sesame"] }]);
});

void test("only a real diet or allergy needs the ingredient list", () => {
  assert.equal(needsIngredientCheck("none", ["none"]), false);
  assert.equal(needsIngredientCheck(undefined, []), false);
  assert.equal(needsIngredientCheck("jain", []), true);
  assert.equal(needsIngredientCheck(undefined, ["soy"]), true);
});
