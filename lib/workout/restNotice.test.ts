import assert from "node:assert/strict";
import { test } from "node:test";
import { nextSetLine } from "./restNotice";
import type { WorkoutSessionExercise } from "./sessionTypes";

const exercise = (name: string, completed: boolean): WorkoutSessionExercise => ({
  instanceId: name, exerciseId: name, exerciseName: name, muscleGroup: "", equipment: "", restTimerSeconds: 60,
  sets: [{ id: `${name}-1`, type: "normal", setNumber: 1, weight: 10, reps: 10, completed }],
});

test("nextSetLine: names the set to do after the rest", () => {
  const exercises = [exercise("Row", true), exercise("Shoulder press", false)];
  assert.equal(nextSetLine({ exercises }, "Row", "kg"), "Next: Shoulder press, 10 kg × 10");
});

test("nextSetLine: nothing left to do", () => {
  assert.equal(nextSetLine({ exercises: [exercise("Row", true)] }, "Row", "kg"), "That was the last set");
});
