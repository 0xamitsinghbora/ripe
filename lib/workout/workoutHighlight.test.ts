import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { WorkoutSession } from "./sessionTypes";
import { lineWeight, workoutHighlight, workoutHighlightMap } from "./workoutHighlight";

const DAY = 86_400_000;
const NOW = new Date(2025, 0, 30, 12).getTime();

function session(daysAgo: number, lifts: [name: string, weight: number, reps: number][], minutes = 40): WorkoutSession {
  return {
    id: `s${daysAgo}`,
    title: "Push",
    startTime: NOW - daysAgo * DAY,
    durationSeconds: minutes * 60,
    volumeKg: 0,
    totalSets: 1,
    totalReps: 1,
    exercises: lifts.map(([exerciseName, weight, reps]) => ({
      instanceId: exerciseName,
      exerciseId: exerciseName,
      exerciseName,
      muscleGroup: "",
      equipment: "Dumbbell",
      restTimerSeconds: 90,
      sets: [{ id: "1", type: "normal", setNumber: 1, weight, reps, completed: true }],
    })),
  };
}

describe("workoutHighlight", () => {
  it("leads with the biggest weight increase", () => {
    const today = session(0, [["Press", 10, 8], ["Bench", 41, 8]]);
    const h = workoutHighlight(today, [today, session(7, [["Press", 8, 10], ["Bench", 40, 8]])], "kg");
    assert.equal(h?.title, "Press: 10 kg, up from 8 kg");
    assert.equal(h.short, "Press +2 kg");
    assert.equal(h.detail, "Your first increase on this one");
  });
  it("says how long the last increase took", () => {
    const history = [session(7, [["Press", 8, 10]]), session(21, [["Press", 8, 8]]), session(28, [["Press", 6, 8]])];
    assert.equal(workoutHighlight(session(0, [["Press", 10, 8]]), history, "kg")?.detail, "Your first increase in 3 weeks");
  });
  it("falls back to reps, with or without weight", () => {
    const history = [session(7, [["Press", 8, 10], ["Push-Ups", 0, 12]])];
    assert.equal(workoutHighlight(session(0, [["Press", 8, 11]]), history, "kg")?.short, "Press +1 rep");
    assert.equal(workoutHighlight(session(0, [["Push-Ups", 0, 14]]), history, "kg")?.title, "Push-Ups: 14 reps, up from 12");
  });
  it("marks the first workout", () => {
    assert.equal(workoutHighlight(session(0, [["Press", 8, 10]]), [], "kg")?.short, "First workout");
  });
  it("marks the longest, once there is something to compare", () => {
    const history = [1, 2, 3].map((d) => session(d, [["Row", 20, 10]], 30));
    assert.equal(workoutHighlight(session(0, [["Squat", 20, 10]], 50), history, "kg")?.short, "Longest yet");
    assert.equal(workoutHighlight(session(0, [["Squat", 20, 10]], 50), history.slice(0, 2), "kg"), null);
  });
  it("stays quiet when nothing improved", () => {
    const history = [session(7, [["Press", 10, 10]])];
    assert.equal(workoutHighlight(session(0, [["Press", 8, 10]]), history, "kg"), null);
  });
});

describe("workoutHighlightMap", () => {
  it("matches single-session workoutHighlight across a multi-session history", () => {
    const history = [
      session(28, [["Press", 6, 8]], 30),
      session(21, [["Press", 8, 8]], 30),
      session(14, [["Press", 8, 10]], 35),
      session(7, [["Squat", 40, 8]], 50),
      session(0, [["Press", 10, 8], ["Bench", 41, 8]], 40),
    ];
    const map = workoutHighlightMap(history, "kg");
    for (const s of history) {
      assert.deepEqual(map.get(s.id), workoutHighlight(s, history, "kg"));
    }
  });
});

describe("lineWeight", () => {
  it("prefers the plan's target", () => {
    const history = [session(7, [["Press", 8, 10]])];
    assert.equal(lineWeight({ exerciseName: "Press", nextWeightKg: 9 }, history), 9);
    assert.equal(lineWeight({ exerciseName: "Press" }, history), 8);
    assert.equal(lineWeight({ exerciseName: "Row" }, history), undefined);
  });
});
