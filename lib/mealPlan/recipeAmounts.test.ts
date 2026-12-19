import assert from "node:assert/strict";
import { test } from "node:test";
import { isLikelyAtHome, scaleAmount } from "./recipeAmounts";

test("scaleAmount: numbers scale, words stay", () => {
  assert.equal(scaleAmount("200 g", 2), "400 g");
  assert.equal(scaleAmount("1 medium", 3), "3 medium");
  assert.equal(scaleAmount("½ cup", 2), "1 cup");
  assert.equal(scaleAmount("1 1/2 tbsp", 2), "3 tbsp");
  assert.equal(scaleAmount("1½ tbsp", 3), "4½ tbsp");
  assert.equal(scaleAmount("1/4 tsp", 3), "¾ tsp");
  assert.equal(scaleAmount("2-3 cloves", 2), "4-6 cloves");
  assert.equal(scaleAmount("2.5 g", 4), "10 g");
  assert.equal(scaleAmount("a pinch", 4), "a pinch");
  assert.equal(scaleAmount("", 2), "");
});

test("scaleAmount: one serving leaves the text as written", () => {
  assert.equal(scaleAmount("1 1/2 tbsp", 1), "1 1/2 tbsp");
});

test("isLikelyAtHome: basics and stocked staples", () => {
  assert.equal(isLikelyAtHome("Salt", undefined), true);
  assert.equal(isLikelyAtHome("Garam masala", []), true);
  assert.equal(isLikelyAtHome("Paneer", ["atta", "ghee"]), false);
  assert.equal(isLikelyAtHome("Whole wheat flour (atta)", ["atta"]), true);
  assert.equal(isLikelyAtHome("Brown rice", ["white_rice"]), false);
  assert.equal(isLikelyAtHome("Basmati rice", ["white_rice"]), true);
  assert.equal(isLikelyAtHome("Cooking oil", ["mustard_oil"]), true);
});
