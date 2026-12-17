import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applySetUpdates, type WorkoutSet } from "./sessionTypes";

function makeSet(id: string, setNumber: number, weight: number, completed = false): WorkoutSet {
  return {
    id,
    type: "normal",
    setNumber,
    weight,
    reps: 10,
    completed,
  };
}

describe("applySetUpdates", () => {
  it("replicates weight only to uncompleted sets below the edited set", () => {
    const sets = [
      makeSet("s1", 1, 20, true),
      makeSet("s2", 2, 20, false),
      makeSet("s3", 3, 20, true),
      makeSet("s4", 4, 20, false),
    ];

    const updated = applySetUpdates(sets, "s2", { weight: 25 });

    assert.equal(updated[0]?.weight, 20);
    assert.equal(updated[1]?.weight, 25);
    assert.equal(updated[2]?.weight, 20);
    assert.equal(updated[3]?.weight, 25);
  });

  it("does not replicate reps or other fields to neighboring sets", () => {
    const sets = [
      makeSet("s1", 1, 20, false),
      makeSet("s2", 2, 20, false),
    ];

    const updated = applySetUpdates(sets, "s1", { reps: 12 });

    assert.equal(updated[0]?.reps, 12);
    assert.equal(updated[1]?.reps, 10);
  });
});
