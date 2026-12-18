import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EXERCISE_LIBRARY } from "./exerciseLibrary";
import { starterWorkout } from "./starterWorkout";

const lib = new Map(EXERCISE_LIBRARY.map((e) => [e.name, e]));

describe("starterWorkout", () => {
  it("is a 6-move bodyweight circuit", () => {
    const day = starterWorkout();
    assert.equal(day.exercises.length, 6);
    for (const ex of day.exercises) {
      assert.deepEqual(lib.get(ex.name)?.equipment, ["bodyweight"], ex.name);
      assert.equal(ex.sets, 3);
    }
    assert.equal(new Set(day.exercises.map((e) => e.name)).size, 6);
  });

  it("uses floor push-ups only for those who can do one", () => {
    assert.ok(!starterWorkout().exercises.some((e) => e.name === "Push Up"));
    assert.ok(starterWorkout({ canPushUp: true }).exercises.some((e) => e.name === "Push Up"));
  });

  it("avoids moves unsafe for injuries and jumping when low impact", () => {
    const day = starterWorkout({ injuries: ["knee_pain", "shoulder_impingement"], lowImpact: true });
    assert.ok(day.exercises.length >= 4);
    for (const ex of day.exercises) {
      const info = lib.get(ex.name);
      assert.ok(info, ex.name);
      assert.ok(!info.contraindications.some((c) => c === "knee_pain" || c === "shoulder_impingement"), ex.name);
      assert.ok(!info.jointStressTags.includes("high_impact"), ex.name);
    }
  });

  it("is the same for the same options", () => {
    assert.deepEqual(starterWorkout({ lowImpact: true }), starterWorkout({ lowImpact: true }));
  });
});
