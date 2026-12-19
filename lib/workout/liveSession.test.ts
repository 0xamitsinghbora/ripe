import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { currentExercise, exerciseAfter, restLeft, swapInSession, undoSwap, upNext, workoutEnd } from "./liveSession";
import type { WorkoutSessionExercise } from "./sessionTypes";

const ex = (instanceId: string, done: boolean[]): WorkoutSessionExercise => ({
  instanceId, exerciseId: instanceId, exerciseName: instanceId, muscleGroup: "", equipment: "", restTimerSeconds: 60,
  sets: done.map((completed, i) => ({ id: `${instanceId}${i}`, type: "normal", setNumber: i + 1, weight: 0, reps: 5, completed })),
});

describe("liveSession", () => {
  const session = { exercises: [ex("a", [true, false]), ex("b", [true, true]), ex("c", [false])] };
  it("shows the picked exercise, else the first with work left", () => {
    assert.equal(currentExercise({ ...session, currentId: "b" })?.instanceId, "b");
    assert.equal(currentExercise(session)?.instanceId, "a");
    assert.equal(currentExercise({ exercises: [ex("b", [true])], currentId: "gone" })?.instanceId, "b");
    assert.equal(currentExercise({ exercises: [] }), undefined);
  });
  it("moves on, then comes back to what was skipped", () => {
    assert.equal(exerciseAfter(session, "a")?.instanceId, "c");
    assert.equal(exerciseAfter(session, "c")?.instanceId, "a");
    assert.equal(exerciseAfter({ exercises: [ex("b", [false])] }, "b"), undefined);
  });
  it("finds the next set", () => {
    assert.deepEqual([upNext(session, "a")?.exercise.instanceId, upNext(session, "a")?.number], ["a", 2]);
    assert.equal(upNext(session, "b")?.exercise.instanceId, "c");
    assert.equal(upNext({ exercises: [ex("b", [true])] }, "b"), undefined);
  });
  it("ends a forgotten workout at its last set", () => {
    const min = 60_000;
    assert.equal(workoutEnd({ startTime: 0, lastSetAt: 40 * min }, 60 * min), 60 * min);
    assert.equal(workoutEnd({ startTime: 0, lastSetAt: 40 * min }, 100 * min), 100 * min);
    assert.equal(workoutEnd({ startTime: 0, lastSetAt: 40 * min }, 4260 * min), 40 * min);
    // Started by an older version, or the clock was moved back.
    assert.equal(workoutEnd({ startTime: 0 }, 4260 * min), 4260 * min);
    assert.equal(workoutEnd({ startTime: 50 * min, lastSetAt: 40 * min }, 4260 * min), 4260 * min);
  });
  it("counts rest from the clock", () => {
    assert.equal(restLeft(10_000, 4_500), 6);
    assert.equal(restLeft(10_000, 11_000), 0);
  });
});

describe("swapInSession", () => {
  const to = { exerciseId: "p", exerciseName: "Push-up", muscleGroup: "Chest", equipment: "Bodyweight" };
  it("swaps in place when nothing is done yet", () => {
    const [swapped, ...rest] = swapInSession([ex("a", [false, false])], "a", to, undefined, "new");
    assert.equal(rest.length, 0);
    assert.deepEqual([swapped.instanceId, swapped.exerciseName, swapped.sets.length], ["a", "Push-up", 2]);
  });
  it("keeps done sets under the old name, and can be undone", () => {
    const before = ex("a", [true, false]);
    const list = swapInSession([before, ex("b", [false])], "a", to, { weight: 5, reps: 12 }, "new");
    assert.deepEqual(list.map((e) => e.instanceId), ["a", "new", "b"]);
    assert.deepEqual([list[0].sets.length, list[1].sets.length, list[1].sets[0].weight], [1, 1, 5]);
    assert.deepEqual(undoSwap(list, before, "new").map((e) => e.sets.length), [2, 1]);
  });
  it("adds a set when every set was done", () => {
    const list = swapInSession([ex("a", [true])], "a", to, undefined, "new");
    assert.equal(list[1].sets[0].completed, false);
  });
});
