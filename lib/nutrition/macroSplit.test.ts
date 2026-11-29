import assert from "node:assert/strict";
import { test } from "node:test";
import { applyMacroSplit, clampSplit, splitOf } from "./macroSplit";

const targets = { calories: 2000, protein: 150, fat: 67, carbs: 200 };

void test("a split keeps the calories and divides them as asked", () => {
  const next = applyMacroSplit(targets, { protein: 40, fat: 25 });
  assert.equal(next.calories, 2000);
  assert.equal(next.protein, 200);
  assert.equal(next.fat, 56);
  assert.equal(next.carbs, 175);
});

void test("no split leaves the plan's targets as they are", () => {
  assert.equal(applyMacroSplit(targets, undefined), targets);
});

void test("splits are kept within sane bounds, with something left for carbs", () => {
  assert.deepEqual(clampSplit({ protein: 80, fat: 5 }), { protein: 50, fat: 15 });
  assert.deepEqual(clampSplit({ protein: 50, fat: 50 }), { protein: 50, fat: 45 });
});

void test("the split of existing targets adds up to 100", () => {
  const split = splitOf(targets);
  assert.equal(split.protein + split.fat + split.carbs, 100);
  assert.equal(split.protein, 30);
});
