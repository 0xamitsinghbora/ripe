import assert from "node:assert/strict";
import { test } from "node:test";
import { plannedWorkouts } from "@/shared/nutrition/buildNutritionInputs";

test("the workout plan's days honor the exercise answer, raised one step only on fast", () => {
  // "All in" from "Not at all": three to five days, not a six-day split.
  assert.equal(plannedWorkouts({ activityLevel: "sedentary", pace: "fast" }), "3-5");
  assert.equal(plannedWorkouts({ activityLevel: "sedentary", pace: "slow" }), "0-2");
  assert.equal(plannedWorkouts({ activityLevel: "sedentary", pace: "standard" }), "0-2");
  assert.equal(plannedWorkouts({ activityLevel: "lightly_active", pace: undefined }), "0-2");
  assert.equal(plannedWorkouts({ activityLevel: "lightly_active", pace: "standard" }), "0-2");
  assert.equal(plannedWorkouts({ activityLevel: "lightly_active", pace: "fast" }), "3-5");
  assert.equal(plannedWorkouts({ activityLevel: "moderately_active", pace: "fast" }), "6+");
  // Already training six days: an easier effort doesn't take days away.
  assert.equal(plannedWorkouts({ activityLevel: "very_active", pace: "standard" }), "6+");
});
