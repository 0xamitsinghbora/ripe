import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  adjustSleepTarget,
  adjustStepsTarget,
  computeAutoSleepTarget,
  computeAutoStepsTarget,
  resolveSleepTarget,
  resolveStepsTarget,
  SLEEP_TARGET_MAX,
  SLEEP_TARGET_MIN,
  STEPS_TARGET_MAX,
  STEPS_TARGET_MIN,
} from "./dailyTargets";

describe("dailyTargets", () => {
  it("auto-computes steps higher for fat loss and steps-only users", () => {
    const deskLoss = computeAutoStepsTarget({ goal: "lose", dailyMovement: "desk", activityLevel: "sedentary", weeklyWorkouts: "3-5" });
    const stepsOnly = computeAutoStepsTarget({ goal: "lose", dailyMovement: "walking", activityLevel: "lightly_active", weeklyWorkouts: "0" });
    assert.equal(deskLoss, 8000);
    assert.equal(stepsOnly, 11000);
  });

  it("auto-computes sleep target higher for heavy training load", () => {
    assert.equal(computeAutoSleepTarget({ goal: "maintain", weeklyWorkouts: "0-2" }), 7.5);
    assert.equal(computeAutoSleepTarget({ goal: "lose", weeklyWorkouts: "3-5" }), 8);
    assert.equal(computeAutoSleepTarget({ goal: "gain", weeklyWorkouts: "6+" }), 8);
  });

  it("adjusts targets from user feasibility feedback and clamps to bounds", () => {
    assert.equal(adjustStepsTarget(8000, "too_high"), 7000);
    assert.equal(adjustStepsTarget(STEPS_TARGET_MIN, "too_high"), STEPS_TARGET_MIN);
    assert.equal(adjustStepsTarget(STEPS_TARGET_MAX, "easy"), STEPS_TARGET_MAX);

    assert.equal(adjustSleepTarget(8, "too_high"), 7.5);
    assert.equal(adjustSleepTarget(SLEEP_TARGET_MIN, "too_high"), SLEEP_TARGET_MIN);
    assert.equal(adjustSleepTarget(SLEEP_TARGET_MAX, "easy"), SLEEP_TARGET_MAX);
  });

  it("prefers saved user-adjusted targets over auto defaults", () => {
    assert.equal(resolveStepsTarget({ stepsTarget: 6500 } as never), 6500);
    assert.equal(resolveSleepTarget({ sleepTargetHours: 7 } as never), 7);
  });
});
