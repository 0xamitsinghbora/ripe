import assert from "node:assert/strict";
import { test } from "node:test";
import { stepProgress } from "./stepProgress";

void test("the intro step is not counted", () => {
  assert.deepEqual(stepProgress([false, false, false, false], 1), { position: 0, total: 3 });
  assert.deepEqual(stepProgress([false, false, false, false], 3), { position: 2, total: 3 });
});

void test("skipped steps are left out of position and total", () => {
  // Step 2 is skipped: being on step 3 is the second shown step of three.
  assert.deepEqual(stepProgress([false, false, true, false, false], 3), { position: 1, total: 3 });
});

void test("empty and intro-only lists have no steps", () => {
  assert.deepEqual(stepProgress([], 0), { position: 0, total: 0 });
  assert.deepEqual(stepProgress([false], 0), { position: 0, total: 0 });
});
