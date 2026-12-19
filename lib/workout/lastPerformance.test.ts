import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { lastPerformance } from "./lastPerformance";
import type { WorkoutSession, WorkoutSet } from "./sessionTypes";

const set = (weight: number, reps: number, completed = true): WorkoutSet => ({
  id: `${weight}-${reps}`, type: "normal", setNumber: 1, weight, reps, completed,
});
const session = (sets: WorkoutSet[], exerciseName = "Squat"): Pick<WorkoutSession, "exercises"> => ({
  exercises: [{ instanceId: "1", exerciseId: "x", exerciseName, muscleGroup: "", equipment: "", restTimerSeconds: 90, sets }],
});

describe("lastPerformance", () => {
  it("finds the same set, else the last one done", () => {
    const history = [session([set(50, 8), set(55, 6), set(60, 5, false)])];
    assert.deepEqual(lastPerformance(history, "squat", 0), { weight: 50, reps: 8 });
    assert.deepEqual(lastPerformance(history, "squat", 4), { weight: 55, reps: 6 });
    assert.deepEqual(lastPerformance(history, "squat"), { weight: 55, reps: 6 });
  });
  it("skips sessions where nothing was finished, and counts bodyweight", () => {
    assert.deepEqual(lastPerformance([session([set(50, 8, false)]), session([set(0, 12)])], "Squat"), { weight: 0, reps: 12 });
  });
  it("is empty for a new exercise", () => {
    assert.equal(lastPerformance([], "Squat"), undefined);
  });
});
