import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { repeatRoutine, setText } from "./sessionLog";

const ex = { exerciseName: "Row", exerciseId: "x" };

describe("sessionLog", () => {
  it("writes a set with and without weight", () => {
    assert.equal(setText({ weight: 12, reps: 10 }, ex, "kg"), "12 kg × 10");
    assert.equal(setText({ weight: 0, reps: 10 }, ex, "kg"), "10 reps");
    assert.equal(setText({ weight: 0, reps: 1 }, ex, "kg"), "1 rep");
    assert.equal(setText({ weight: 0, reps: 30 }, { ...ex, targetReps: "30 sec" }, "kg"), "30 sec");
  });
  it("repeats a workout with its own sets and reps", () => {
    const set = { id: "1", type: "normal" as const, setNumber: 1, weight: 20, reps: 8, completed: true };
    const routine = repeatRoutine({
      id: "s", title: "Pull", startTime: 0, durationSeconds: 0, volumeKg: 0, totalSets: 2, totalReps: 16,
      exercises: [{ ...ex, instanceId: "i", muscleGroup: "Back", equipment: "Cable", restTimerSeconds: 0, sets: [set, set] }],
    });
    const [row] = routine.exercises;
    assert.deepEqual([row.targetSets, row.targetReps, row.restTimerSeconds], [2, "8", 90]);
  });
});
