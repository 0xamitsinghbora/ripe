import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classifyCapture } from "./classifyCapture";
import { CAPTURE_HINTS, hintAt } from "./hints";

/** About what fits beside the buttons on a 360 dp phone. */
const MAX_LENGTH = 21;

describe("capture hints", () => {
  for (const hint of Object.values(CAPTURE_HINTS).flat()) {
    it(`"${hint}" fits and does what it says`, () => {
      assert.ok(hint.length <= MAX_LENGTH);
      assert.equal(classifyCapture(hint).kind === "question", hint.startsWith("Ask"));
    });
  }

  it("logs the weight, water and sets it suggests", () => {
    assert.deepEqual(classifyCapture("Log weight 72 kg"), { kind: "weight", kg: 72 });
    assert.deepEqual(classifyCapture("Log 500 ml water"), { kind: "water", ml: 500 });
    assert.equal(classifyCapture("Log bench 3 × 8").kind, "set");
  });

  it("goes round, showing both logging and asking first", () => {
    assert.equal(hintAt("day", CAPTURE_HINTS.day.length), hintAt("day", 0));
    for (const set of ["day", "late", "training"] as const) {
      assert.match(hintAt(set, 0), /^Log/);
      assert.match(hintAt(set, 1), /^Ask/);
    }
  });

  it("personalizes the weight example when a user weight is known", () => {
    assert.equal(hintAt("day", 4, "62 kg"), "Log weight 62 kg");
    assert.equal(hintAt("day", 4, "137 lbs"), "Log weight 137 lbs");
    assert.equal(hintAt("day", 4), "Log weight 72 kg");
  });

  it("avoids squat hint for knee or lower-back injuries (ISSUE-0100)", () => {
    assert.equal(hintAt("training", 1, undefined, ["knee_pain"]), "Ask how to warm up");
    assert.equal(hintAt("training", 1, undefined, ["lower_back_injury"]), "Ask how to warm up");
    assert.equal(hintAt("training", 1), "Ask how to squat");
  });

  it("skips the weight-logging hint when weight is already logged today", () => {
    assert.notEqual(hintAt("day", 4, "82 kg", undefined, true), "Log weight 82 kg");
  });
});
