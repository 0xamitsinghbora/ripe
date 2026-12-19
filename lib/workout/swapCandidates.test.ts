import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EXERCISE_LIBRARY, findLibraryExercise, isExerciseSafeForInjuries } from "@/shared/planning/exerciseLibrary";
import { searchExercises, swapCandidates, swapInPlan } from "./swapCandidates";

const bench = { exerciseId: "ex-bench-press", exerciseName: "Barbell Bench Press" };

describe("swapCandidates", () => {
  it("keeps to the same main muscle and the user's equipment", () => {
    const found = swapCandidates(bench, { equipment: ["dumbbell"] });
    assert.ok(found.length > 0);
    for (const c of found) {
      const ex = findLibraryExercise(c.exerciseId);
      assert.ok(ex);
      assert.ok(ex.primary.includes("chest"), c.exerciseName);
      assert.ok(ex.equipment.every((e) => e === "dumbbell" || e === "bodyweight"), c.exerciseName);
    }
    assert.ok(!found.some((c) => c.exerciseId === bench.exerciseId));
  });
  it("leaves out what hurts", () => {
    for (const c of swapCandidates({ exerciseId: "ex-squat", exerciseName: "" }, { injuries: ["knee_pain"] })) {
      const ex = findLibraryExercise(c.exerciseId);
      assert.ok(ex && isExerciseSafeForInjuries(ex, ["knee_pain"]), c.exerciseName);
    }
  });
  it("gives every choice a reason, and nothing for an unknown exercise", () => {
    for (const ex of EXERCISE_LIBRARY) {
      for (const c of swapCandidates({ exerciseId: ex.id, exerciseName: ex.name })) assert.ok(c.reason.length > 0);
    }
    assert.deepEqual(swapCandidates({ exerciseId: "x", exerciseName: "My own move" }), []);
  });
});

describe("searchExercises", () => {
  it("matches name, muscle or kit", () => {
    assert.ok(searchExercises("deadlift").length > 0);
    assert.ok(searchExercises("calves").every((e) => e.muscleGroup === "Calves" || /calves/i.test(e.exerciseName)));
    assert.deepEqual(searchExercises("  "), []);
  });
});

describe("swapInPlan", () => {
  it("replaces it on that day only and keeps the sets", () => {
    const ex = { name: "Barbell Bench Press", sets: 4, reps: "6-8", restSeconds: 120 };
    const day = { name: "A", focus: "", exercises: [ex] };
    const next = swapInPlan({ days: [day, day] }, 0, ex.name, { exerciseId: "ex-pushups", exerciseName: "Push-Ups" });
    assert.equal(next.days[0].exercises[0].name, "Push-Ups");
    assert.equal(next.days[0].exercises[0].sets, 4);
    assert.equal(next.days[1].exercises[0].name, ex.name);
  });
});
