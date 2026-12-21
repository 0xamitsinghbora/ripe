import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bestPoint, liftProgress, liftTrendNote, mainLifts, workoutsPerWeek } from "./liftProgress";
import type { WorkoutSession } from "./sessionTypes";

const WEEK = 7 * 86_400_000;
const NOW = 100 * WEEK;
const session = (weeksAgo: number, lifts: [string, number, number][]): WorkoutSession => ({
  id: String(weeksAgo), title: "", startTime: NOW - weeksAgo * WEEK, durationSeconds: 0, volumeKg: 0, totalSets: 0, totalReps: 0,
  exercises: lifts.map(([exerciseName, weight, reps]) => ({
    instanceId: exerciseName, exerciseId: "x", exerciseName, muscleGroup: "", equipment: "", restTimerSeconds: 0,
    sets: [{ id: "1", type: "normal" as const, setNumber: 1, weight, reps, completed: true }],
  })),
});
const of = (values: [number, number, number][], since = 0) =>
  liftProgress(values.map(([ago, w, r]) => session(ago, [["Press", w, r]])), "press", since);

describe("liftProgress", () => {
  it("lists the lifts done most", () => {
    const history = [session(0, [["Press", 8, 8]]), session(1, [["Row", 8, 8], ["press", 8, 8]])];
    assert.deepEqual(mainLifts(history), ["Press", "Row"]);
    assert.deepEqual(mainLifts(history, 1), ["Press"]);
  });
  it("takes the best set of each workout in range, oldest first", () => {
    const lift = of([[0, 12, 8], [4, 10, 10], [20, 5, 5]], NOW - 10 * WEEK);
    assert.deepEqual(lift.points.map((p) => p.weight), [10, 12]);
    assert.equal(bestPoint(lift)?.weight, 12);
    assert.equal(of([[0, 0, 18]]).kind, "reps");
  });
  it("says up, flat, down, or not enough yet", () => {
    assert.equal(liftTrendNote(of([[0, 12, 8], [5, 10, 8], [10, 8, 8]]), "kg"), "Up 4 kg in 10 weeks. Steady, keep going.");
    assert.equal(liftTrendNote(of([[0, 8, 8], [2, 8, 8], [3, 8, 8]]), "kg"), "Holding steady for 3 weeks. Try one more rep next time.");
    assert.match(liftTrendNote(of([[0, 6, 8], [2, 8, 8], [3, 8, 8]]), "kg"), /^A dip is normal/);
    assert.match(liftTrendNote(of([[0, 6, 8], [2, 8, 8]]), "kg"), /^Log it a few more/);
    assert.match(liftTrendNote(of([]), "kg"), /^Log it a few more/);
    assert.equal(liftTrendNote(of([[0, 0, 18], [1, 0, 15], [2, 0, 12]]), "kg"), "Up 6 reps in 2 weeks. Steady, keep going.");
    assert.equal(
      liftTrendNote(of([[0, 10, 12], [1, 10, 10], [3, 10, 8]]), "kg"),
      "Up 4 reps at 10 kg in 3 weeks. Steady, keep going.",
    );
    assert.match(liftTrendNote(of([[0, 10, 6], [1, 10, 8], [3, 10, 10]]), "kg"), /^A dip is normal/);
    assert.match(liftTrendNote(of([[0, 35, 12], [1, 37.5, 9], [3, 40, 6]]), "kg"), /^Holding steady on strength/);
  });
  it("averages workouts per week from the first one", () => {
    const history = [0, 1, 2, 3].map((w) => session(w, []));
    assert.equal(workoutsPerWeek(history, 0, NOW), 1.3);
    assert.equal(workoutsPerWeek([], 0, NOW), null);
    assert.equal(workoutsPerWeek([session(0, [])], 0, NOW), 1);
  });
});
