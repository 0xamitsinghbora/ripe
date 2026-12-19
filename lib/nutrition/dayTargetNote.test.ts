import assert from "node:assert/strict";
import { test } from "node:test";
import { dayTargetNote } from "./dayTargetNote";

test("dayTargetNote: nothing to say on a normal day", () => {
  assert.equal(dayTargetNote({ change: 0, reasons: [], paused: false }), undefined);
  assert.equal(dayTargetNote({ change: 0.3, reasons: [], paused: false }), undefined);
});

test("dayTargetNote: says why the target moved", () => {
  assert.equal(dayTargetNote({ change: -150, reasons: ["craving_trim"], paused: false }), "Trimmed 150 for a treat");
  assert.equal(dayTargetNote({ change: -100, reasons: ["festival_bank"], paused: false }), "Saving 100 for the festival");
  assert.equal(dayTargetNote({ change: 1200, reasons: ["festival_day"], paused: false }), "Festival: 1,200 extra");
  assert.equal(
    dayTargetNote({ change: -250, reasons: ["craving_trim", "festival_bank"], paused: false }),
    "Trimmed 250 for a treat and a festival",
  );
});

test("dayTargetNote: weekend banking says where the calories go", () => {
  assert.equal(dayTargetNote({ change: -150, reasons: [], banked: -150, paused: false }), "Saving 150 for Saturday");
  assert.equal(dayTargetNote({ change: 750, reasons: [], banked: 750, paused: false }), "750 extra you saved on weekdays");
  // A second reason on the same day: the plain sentence covers both.
  assert.equal(dayTargetNote({ change: -250, reasons: ["craving_trim"], banked: -150, paused: false }), "Trimmed 250 for a treat");
});

test("dayTargetNote: a pause comes first", () => {
  assert.equal(dayTargetNote({ change: 400, reasons: ["festival_day"], paused: true }), "Paused: maintenance");
});
