import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { moveItem, newTemplate, nextRoutineName } from "./routineDraft";

describe("routineDraft", () => {
  it("names a routine with the first free number", () => {
    assert.equal(nextRoutineName([]), "Routine 1");
    assert.equal(nextRoutineName([{ title: "routine 1 " }, { title: "Pull" }, { title: "Routine 3" }]), "Routine 2");
  });
  it("moves one item and ignores places that don't exist", () => {
    assert.deepEqual(moveItem(["a", "b", "c"], 0, 2), ["b", "c", "a"]);
    assert.deepEqual(moveItem(["a", "b", "c"], 2, 1), ["a", "c", "b"]);
    assert.deepEqual(moveItem(["a", "b"], 0, -1), ["a", "b"]);
  });
  it("starts with 3 sets and a rest", () => {
    const t = newTemplate({ id: "x", name: "X", muscleGroup: "Back", equipment: "Cable", defaultRestSeconds: 0 });
    assert.deepEqual([t.targetSets, t.targetReps, t.restTimerSeconds], [3, "8-12", 90]);
  });
});
