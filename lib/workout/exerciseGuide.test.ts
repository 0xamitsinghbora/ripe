import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EXERCISE_LIBRARY } from "@/shared/planning/exerciseLibrary";
import { exerciseCues, feelItIn, progression } from "./exerciseGuide";

const by = (exerciseId: string) => ({ exerciseId, exerciseName: "" });

describe("exerciseGuide", () => {
  it("has three different cues for every exercise", () => {
    for (const ex of EXERCISE_LIBRARY) assert.equal(new Set(exerciseCues(ex.id)).size, 3, ex.name);
    assert.deepEqual(exerciseCues("my own move"), []);
  });
  it("names where to feel it", () => {
    assert.equal(feelItIn("ex-bench-press"), "Chest, shoulders and triceps");
    assert.equal(feelItIn("nothing"), "");
  });
  it("steps up and down, and stops at the ends", () => {
    assert.equal(progression(by("ex-pushups"), "easier")?.exerciseId, "incline-push-up");
    assert.equal(progression(by("ex-pushups"), "harder")?.exerciseId, "decline-push-up");
    assert.equal(progression(by("wall-push-up"), "easier"), undefined);
  });
  it("skips what they can't do or don't have", () => {
    assert.equal(progression(by("ex-pushups"), "harder", { injuries: ["shoulder_impingement"] }), undefined);
    assert.equal(progression(by("ex-squat"), "easier", { equipment: ["barbell"] })?.exerciseId, "bw-squat");
  });
});
