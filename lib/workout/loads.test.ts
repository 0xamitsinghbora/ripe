import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { firstTarget, formatLoad, isBodyweight, isTimed, loadMultiplier, repsAfterSwap, setsLine, steppedWeight, weightHint } from "./loads";

describe("loads", () => {
  it("writes a set line", () => {
    assert.equal(setsLine(3, "8-12", 12.5, "kg"), "3 × 8–12 · 12.5 kg");
    assert.equal(setsLine(3, "30 sec", undefined, "kg"), "3 × 30 sec");
    assert.equal(setsLine(3, "10", 0, "kg"), "3 × 10");
    assert.equal(formatLoad(20, "lbs"), "44.1 lbs");
  });
  it("reads the first target", () => {
    assert.equal(firstTarget("8-12"), 8);
    assert.equal(firstTarget("30 sec"), 30);
    assert.equal(firstTarget("AMRAP"), 10);
    assert.equal(firstTarget(undefined), 10);
  });
  it("knows seconds and bodyweight", () => {
    assert.equal(isTimed({ exerciseName: "Anything", targetReps: "30 sec" }), true);
    assert.equal(isTimed({ exerciseName: "Plank", exerciseId: "ex-plank" }), true);
    assert.equal(isTimed({ exerciseName: "Second Pull" }), false);
    assert.equal(isBodyweight({ equipment: "bodyweight" }), true);
  });
  it("steps small for light dumbbells and 2.5 kg otherwise", () => {
    assert.equal(steppedWeight("Dumbbell", 8, 1, "kg"), 9);
    assert.equal(steppedWeight("Dumbbell", 10, -1, "kg"), 9);
    assert.equal(steppedWeight("Dumbbell", 10, 1, "kg"), 12.5);
    assert.equal(steppedWeight("Barbell", 1, -1, "kg"), 0);
  });
  it("keeps whole pounds over many taps", () => {
    let kg = 0;
    for (let i = 0; i < 9; i++) kg = steppedWeight("Barbell", kg, 1, "lbs");
    assert.equal(formatLoad(kg, "lbs"), "45 lbs");
  });
  it("clarifies per-hand weight for bilateral dumbbell and kettlebell moves", () => {
    assert.equal(weightHint({ equipment: "Dumbbell", exerciseName: "Dumbbell Bench Press" }), "Per dumbbell");
    assert.equal(weightHint({ equipment: "Kettlebell", exerciseName: "Kettlebell Press" }), "Per kettlebell");
    assert.equal(weightHint({ equipment: "Dumbbell", exerciseName: "Goblet Squat" }), undefined);
    assert.equal(weightHint({ equipment: "Barbell", exerciseName: "Bench Press" }), undefined);
  });
  it("multiplies volume by 2 only for bilateral per-hand lifts (ISSUE-0104)", () => {
    assert.equal(loadMultiplier({ equipment: "Dumbbell", exerciseName: "Dumbbell Bench Press" }), 2);
    assert.equal(loadMultiplier({ equipment: "Kettlebell", exerciseName: "Kettlebell Press" }), 2);
    assert.equal(loadMultiplier({ equipment: "Dumbbell", exerciseName: "Single-Arm Dumbbell Row" }), 1);
    assert.equal(loadMultiplier({ equipment: "Dumbbell", exerciseName: "Goblet Squat" }), 1);
    assert.equal(loadMultiplier({ equipment: "Barbell", exerciseName: "Bench Press" }), 1);
  });
});

it("keeps the reps of a swap, unless one of the two is held for time", () => {
  assert.equal(repsAfterSwap("8-12", { exerciseName: "Push-up", exerciseId: "x" }), "8-12");
  assert.equal(repsAfterSwap("30 sec", { exerciseName: "Nothing known", exerciseId: "x" }), "10");
});
