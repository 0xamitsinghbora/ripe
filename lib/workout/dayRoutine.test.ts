import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dayRoutine, dayTitle, targetKey } from "./dayRoutine";

const day = {
  name: "Push",
  focus: "Chest",
  exercises: [
    { name: "Barbell Bench Press", sets: 4, reps: "6-8", restSeconds: 120, exerciseId: "ex-bench-press", notes: "cue" },
    { name: "My own move", sets: 2, reps: "10", restSeconds: 60 },
  ],
};

describe("dayRoutine", () => {
  it("carries sets, reps and the next target", () => {
    const routine = dayRoutine(day, "plan-day-0", (s) => s - 1, {
      [targetKey("Barbell Bench Press", "6-8")]: { nextTargetWeightKg: 62.5, nextTargetReps: 6 },
    });
    const [bench, own] = routine.exercises;
    assert.equal(routine.id, "plan-day-0");
    assert.deepEqual([bench.targetSets, bench.nextWeightKg, bench.nextReps], [3, 62.5, 6]);
    assert.equal(bench.notes, undefined);
    assert.equal(own.exerciseId, "custom-my-own-move");
    assert.equal(own.nextWeightKg, undefined);
  });
});

it("drops the day number from a plan day's title", () => {
  assert.equal(dayTitle("Day 1 — Upper A"), "Upper A");
  assert.equal(dayTitle("Full Body"), "Full Body");
  assert.equal(dayTitle("Day 3"), "Day 3");
});
