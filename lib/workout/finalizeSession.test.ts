import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { finalizeWorkoutSession } from "./finalizeSession";
import type { WorkoutSession } from "./sessionTypes";

function makeSession(overrides: Partial<WorkoutSession> = {}): WorkoutSession {
  return {
    id: "s1",
    title: "Push",
    startTime: 1_000,
    endTime: 2_000,
    durationSeconds: 600,
    volumeKg: 0,
    totalSets: 0,
    totalReps: 0,
    exercises: [],
    ...overrides,
  };
}

describe("finalizeWorkoutSession", () => {
  test("computes volume, sets, reps, and detects max-weight PRs against history", () => {
    const history = [
      makeSession({
        id: "past-1",
        exercises: [
          {
            instanceId: "e0",
            exerciseId: "ex-bench",
            exerciseName: "Bench Press",
            muscleGroup: "Chest",
            equipment: "Barbell",
            restTimerSeconds: 90,
            sets: [{ id: "st0", setNumber: 1, type: "normal", weight: 80, reps: 5, completed: true }],
          },
        ],
      }),
    ];

    const current = makeSession({
      id: "now-1",
      exercises: [
        {
          instanceId: "e1",
          exerciseId: "ex-bench",
          exerciseName: "Bench Press",
          muscleGroup: "Chest",
          equipment: "Barbell",
          restTimerSeconds: 90,
          sets: [
            { id: "st1", setNumber: 1, type: "normal", weight: 85, reps: 5, completed: true },
            { id: "st2", setNumber: 2, type: "normal", weight: 85, reps: 4, completed: false },
          ],
        },
        {
          instanceId: "e2",
          exerciseId: "ex-plank",
          exerciseName: "Plank",
          muscleGroup: "Core",
          equipment: "Bodyweight",
          restTimerSeconds: 60,
          sets: [{ id: "st3", setNumber: 1, type: "normal", weight: 0, reps: 60, completed: true }],
        },
      ],
    });

    const result = finalizeWorkoutSession(current, history, 5_000, 1_200);
    assert.equal(result.endTime, 5_000);
    assert.equal(result.durationSeconds, 1_200);
    assert.equal(result.totalSets, 2);
    assert.equal(result.totalReps, 5); // timed plank excluded from rep count
    assert.equal(result.volumeKg, 425);
    assert.deepEqual(result.prs, [
      {
        exerciseName: "Bench Press",
        type: "max_weight",
        value: "85 kg",
        previousValue: "80 kg",
      },
    ]);
  });
});
