import assert from "node:assert/strict";
import { test } from "node:test";
import { countForBand, MAX_PUSHUPS, pushupBand, pushupLevel, pushupRanges } from "./pushups";

void test("counts land in the band the plan uses, per sex", () => {
  assert.deepEqual([0, 9, 10, 24, 25, 39, 40].map((n) => pushupBand("male", n)), [0, 0, 1, 1, 2, 2, 3]);
  assert.deepEqual([0, 2, 3, 9, 10, 19, 20].map((n) => pushupBand("female", n)), [0, 0, 1, 1, 2, 2, 3]);
});

void test("quick ranges cover every count once", () => {
  for (const sex of ["male", "female"] as const) {
    const ranges = pushupRanges(sex);
    for (let n = 0; n <= MAX_PUSHUPS; n++) {
      assert.equal(ranges.filter((r) => n >= r.min && n <= r.max).length, 1, `${sex} ${n}`);
    }
  }
  assert.deepEqual(pushupRanges("male").map((r) => r.label), ["0", "1 to 9", "10 to 24", "25 to 39", "40+"]);
});

void test("a saved band opens on a count inside it", () => {
  for (const band of [0, 1, 2, 3] as const) {
    assert.equal(pushupBand("female", countForBand("female", band)), band);
  }
});

void test("none and a few are different levels of the first band", () => {
  assert.equal(pushupLevel("male", 0).name, "Starting point");
  assert.equal(pushupLevel("male", 5).name, "Building up");
  assert.equal(pushupLevel("male", 12).name, "Good base");
  assert.equal(pushupLevel("male", 30).name, "Strong");
  assert.equal(pushupLevel("female", 20).name, "Very strong");
});
