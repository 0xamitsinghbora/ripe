import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyNutrients } from "@/shared/nutrition/nutrientShape";
import { nutrientGroups, nutrientNumber } from "./nutrientRows";

test("nutrientGroups: nothing measured shows nothing, never zeros", () => {
  assert.deepEqual(nutrientGroups(emptyNutrients()), { main: [], watch: [], small: [], rest: [] });
});

test("nutrientGroups: the user's target wins, and sodium shows as salt", () => {
  const nutrients = emptyNutrients();
  nutrients.protein.total = 30;
  nutrients.minerals.sodium = 2;
  const groups = nutrientGroups(nutrients, { protein: 110 });
  assert.deepEqual(groups.main.map((row) => [row.id, row.value, row.target]), [["protein", 30, 110]]);
  assert.deepEqual(groups.watch.map((row) => [row.id, row.value, row.kind]), [["salt", 5, "limit"]]);
  assert.equal(groups.small.length, 0, "sodium isn't listed twice");
});

test("nutrientGroups: small nutrients are in their own unit", () => {
  const nutrients = emptyNutrients();
  nutrients.minerals.iron = 0.018;
  const [iron] = nutrientGroups(nutrients).small;
  assert.equal(iron.unit, "mg");
  assert.ok(Math.abs(iron.value - 18) < 1e-9);
});

test("nutrientNumber: only digits that mean something", () => {
  assert.equal(nutrientNumber(28.4), "28");
  assert.equal(nutrientNumber(4.62), "4.6");
  assert.equal(nutrientNumber(4), "4");
  assert.equal(nutrientNumber(0.349), "0.35");
});
