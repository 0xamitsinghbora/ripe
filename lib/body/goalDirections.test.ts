import assert from "node:assert/strict";
import { test } from "node:test";
import { currentGoal, groupGoals } from "./goalDirections";
import type { GoalOption } from "./goals";

const option = (key: GoalOption["key"], bodyFat: number): GoalOption => ({ key, bodyFat, muscle: "never", extraMuscle: 0 });
const options = [option("stay", 28), option("slim", 22), option("toned", 18), option("muscular", 20), option("ultra_lean", 12)];

void test("groups goals by direction, in a fixed order", () => {
  assert.deepEqual(
    groupGoals(options).map((g) => [g.direction, g.options.map((o) => o.key)]),
    [
      ["lose", ["slim", "ultra_lean"]],
      ["build", ["toned", "muscular"]],
      ["keep", ["stay"]],
    ],
  );
  assert.deepEqual(groupGoals([option("stay", 20)]).map((g) => g.direction), ["keep"]);
});

void test("finds the saved goal by key, then by body", () => {
  assert.equal(currentGoal(options, { goalOption: "toned" })?.key, "toned");
  assert.equal(currentGoal(options, { goalBodyFat: 22, goalExtraMuscle: 0 })?.key, "slim");
  assert.equal(currentGoal(options, { goalOption: "slim", goalReachedAt: 5 })?.key, "stay");
  assert.equal(currentGoal(options, { goal: "lose" })?.key, "slim");
  assert.equal(currentGoal(options, { goal: "gain", goalBodyFat: 99 })?.key, "toned");
  assert.equal(currentGoal(options, {}), undefined);
});
