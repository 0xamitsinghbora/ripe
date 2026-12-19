import assert from "node:assert/strict";
import { test } from "node:test";
import { signed, tapeChange, waistPill, withEarlier } from "./measurements";

const first = { at: new Date(2026, 11, 1).getTime(), neck: 36, waist: 86, hip: 102 };
const last = { at: new Date(2026, 11, 15).getTime(), neck: 36, waist: 83, hip: 103 };

void test("the change runs from the first time to the last", () => {
  assert.equal(tapeChange([first, last], "waist", "metric"), -3);
  assert.equal(tapeChange([first, last], "hip", "metric"), 1);
  assert.equal(tapeChange([first, last], "neck", "metric"), 0);
  assert.equal(tapeChange([first], "waist", "metric"), undefined);
  assert.equal(tapeChange([], "waist", "metric"), undefined);
  assert.equal(tapeChange([first, last], "waist", "imperial"), -1);
});

void test("the waist gets a pill only when it went down", () => {
  assert.equal(waistPill([first, last], "metric"), "−3 cm since 1 Dec");
  assert.equal(waistPill([last, { ...first, at: last.at + 1 }], "metric"), undefined);
  assert.equal(waistPill([first], "metric"), undefined);
});

void test("signs", () => {
  assert.deepEqual([signed(-1), signed(0), signed(2)], ["−1", "0", "+2"]);
});

void test("an older profile's numbers stand in as the first entry", () => {
  assert.deepEqual(withEarlier(undefined, { neck: 36, waist: 86, hip: 102 }, first.at), [first]);
  assert.deepEqual(withEarlier(undefined, { neck: undefined, waist: 86, hip: undefined }, 1), []);
  assert.deepEqual(withEarlier([last], { neck: 36, waist: 86, hip: 102 }, 1), [last]);
});
