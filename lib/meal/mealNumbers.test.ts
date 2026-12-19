import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY_NUMBERS, hasMealNumbers, typedNumber } from "./mealNumbers";

test("typedNumber: blank, broken and negative are 0; a comma is a decimal", () => {
  assert.equal(typedNumber(""), 0);
  assert.equal(typedNumber("abc"), 0);
  assert.equal(typedNumber("-5"), 0);
  assert.equal(typedNumber("450"), 450);
  assert.equal(typedNumber("12,5"), 12.5);
});

test("hasMealNumbers: one number is enough, a name isn't", () => {
  assert.equal(hasMealNumbers(EMPTY_NUMBERS), false);
  assert.equal(hasMealNumbers({ ...EMPTY_NUMBERS, name: "Thali", fiber: "4" }), false);
  assert.equal(hasMealNumbers({ ...EMPTY_NUMBERS, protein: "20" }), true);
});
