import assert from "node:assert/strict";
import { test } from "node:test";
import { skinCycleNote } from "./skinCycle";

void test("returns null when cycle phase is undefined or invalid", () => {
  assert.equal(skinCycleNote(undefined, ["acne"]), null);
  assert.equal(skinCycleNote({ day: 0, length: 28, daysLeft: 29 }, ["acne"]), null);
});

void test("returns calm observational note for period days without medical claims", () => {
  const note = skinCycleNote({ day: 2, length: 28, daysLeft: 27 }, ["sensitive"]);
  assert.ok(note);
  assert.equal(note.phaseLabel, "Period days");
  assert.match(note.note, /gentle/i);
  assert.doesNotMatch(note.note, /causes?|diagnos|pcos|prescription/i);
});

void test("returns pre-period shine/breakout observation for late luteal window", () => {
  const note = skinCycleNote({ day: 25, length: 28, daysLeft: 4 }, ["acne"]);
  assert.ok(note);
  assert.equal(note.phaseLabel, "Pre-period window");
  assert.match(note.note, /breakouts|shinier/i);
  assert.doesNotMatch(note.note, /causes?|will clear/i);
});

void test("returns early-to-mid cycle steady note", () => {
  const note = skinCycleNote({ day: 10, length: 28, daysLeft: 19 }, ["dry"]);
  assert.ok(note);
  assert.equal(note.phaseLabel, "Early-to-mid cycle");
});
