import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EXERCISE_LIBRARY } from "@/shared/planning/exerciseLibrary";
import { getMuscleHighlight } from "./muscleHighlight";

describe("muscleHighlight", () => {
  it("resolves primary, secondary, and view flags for library exercises", () => {
    const bench = getMuscleHighlight("ex-bench-press");
    assert.deepEqual(bench, {
      primary: ["chest"],
      secondary: ["shoulders", "triceps"],
      showFront: true,
      showBack: true,
    });

    const plank = getMuscleHighlight("ex-plank");
    assert.deepEqual(plank, {
      primary: ["core"],
      secondary: [],
      showFront: true,
      showBack: false,
    });

    const legCurl = getMuscleHighlight("ex-lying-leg-curl");
    assert.deepEqual(legCurl, {
      primary: ["hamstrings"],
      secondary: [],
      showFront: false,
      showBack: true,
    });
  });

  it("returns undefined for unknown moves and muscle-less cardio", () => {
    assert.equal(getMuscleHighlight("not-a-move"), undefined);
    assert.equal(getMuscleHighlight("rower-intervals"), undefined);
  });

  it("never duplicates a muscle in both primary and secondary", () => {
    for (const ex of EXERCISE_LIBRARY) {
      const h = getMuscleHighlight(ex.id);
      if (!h) continue;
      for (const m of h.secondary) {
        assert.ok(!h.primary.includes(m), `${ex.id} duplicated ${m}`);
      }
    }
  });
});
