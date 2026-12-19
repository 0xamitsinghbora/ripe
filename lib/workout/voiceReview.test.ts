import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { VoiceWorkoutSet } from "@/shared/api";
import type { WorkoutSessionExercise } from "./sessionTypes";
import { mergeIntoRunning, spokenSets, withSetAdded, withSetRemoved } from "./voiceReview";

const set = (weight: number, reps: number): VoiceWorkoutSet => ({
  set_number: 1, set_type: "working", weight, unit: "kg", reps, rpe: null, notes: null,
});
const ex = (name: string, reps: number[], completed: boolean): WorkoutSessionExercise => ({
  instanceId: name, exerciseId: name, exerciseName: name, muscleGroup: "", equipment: "", restTimerSeconds: 60,
  sets: reps.map((r, i) => ({ id: `${name}${i}`, type: "normal", setNumber: i + 1, weight: 0, reps: r, completed })),
});

describe("voiceReview", () => {
  it("sums up sets in one line", () => {
    assert.equal(spokenSets([set(40, 8), set(40, 8), set(40, 8)]), "3 × 8 · 40 kg");
    assert.equal(spokenSets([set(40, 8), set(40, 10)]), "2 × 8–10 · 40 kg");
    assert.equal(spokenSets([set(0, 12)]), "1 × 12");
    assert.equal(spokenSets([set(40, 8), set(45, 6)]), "40 kg × 8, 45 kg × 6");
    assert.equal(spokenSets([]), "No sets");
  });
  it("adds and removes sets, numbered in order", () => {
    const base = { raw_name: "a", normalized_name: "a", sets: [set(40, 8)] };
    const more = withSetAdded(base, "kg");
    assert.deepEqual(more.sets.map((s) => [s.set_number, s.weight]), [[1, 40], [2, 40]]);
    assert.deepEqual(withSetRemoved(more, 0).sets.map((s) => s.set_number), [1]);
    assert.equal(withSetAdded({ ...base, sets: [] }, "lbs").sets[0].unit, "lbs");
  });
  it("fills the open sets of a running workout and adds what is new", () => {
    const merged = mergeIntoRunning([ex("Squat", [5, 5], false)], [ex("squat", [8, 8, 8], true), ex("Row", [10], true)]);
    assert.deepEqual(merged.map((e) => e.exerciseName), ["Squat", "Row"]);
    assert.deepEqual(merged[0].sets.map((s) => [s.setNumber, s.reps, s.completed]), [[1, 8, true], [2, 8, true], [3, 8, true]]);
  });
});
