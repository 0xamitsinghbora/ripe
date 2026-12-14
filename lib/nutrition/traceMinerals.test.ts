import assert from "node:assert/strict";
import test from "node:test";
import {
  addNutrients,
  emptyNutrients,
  scaleNutrients,
} from "@/shared/nutrition/nutrientShape";

// Chromium, molybdenum, chloride and fluoride are measured for few foods, so
// "no value" must stay apart from a measured 0 through every sum.

test("an empty total has no trace mineral data", () => {
  const n = emptyNutrients();
  assert.equal(n.minerals.chromium, undefined);
  assert.equal(n.minerals.fluoride, undefined);
  assert.equal(n.minerals.zinc, 0);
});

test("a total has a value once any part has one", () => {
  const withMo = emptyNutrients();
  withMo.minerals.molybdenum = 0.00004;
  const total = addNutrients(emptyNutrients(), withMo, 2);
  assert.equal(total.minerals.molybdenum, 0.00008);
  assert.equal(total.minerals.chromium, undefined);
});

test("a measured 0 stays 0", () => {
  const zero = emptyNutrients();
  zero.minerals.fluoride = 0;
  assert.equal(addNutrients(emptyNutrients(), zero).minerals.fluoride, 0);
});

test("scaling keeps absent minerals absent", () => {
  const n = emptyNutrients();
  n.minerals.chromium = 0.00001;
  const scaled = scaleNutrients(n, 3);
  assert.ok(Math.abs((scaled.minerals.chromium ?? 0) - 0.00003) < 1e-12);
  assert.equal(scaled.minerals.chloride, undefined);
});
