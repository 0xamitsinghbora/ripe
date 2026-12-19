import assert from "node:assert/strict";
import { test } from "node:test";
import { weightNote } from "./weightNote";

const now = new Date(2026, 11, 18, 7, 10).getTime();
const ago = (days: number, hour = 20) => new Date(2026, 11, 18 - days, hour).getTime();
const start = (text: string) => text.split(". ")[0];

test("weightNote: says the change and since when", () => {
  assert.equal(start(weightNote({ value: 77, last: { value: 77.2, at: ago(1) }, now })), "−0.2 from yesterday");
  assert.equal(start(weightNote({ value: 77.5, last: { value: 77, at: ago(3) }, now })), "+0.5 from 3 days ago");
  assert.equal(start(weightNote({ value: 77, last: { value: 78, at: ago(40) }, now })), "−1.0 from your last weigh-in");
  assert.equal(start(weightNote({ value: 77, last: { value: 77, at: ago(0, 6) }, now })), "Same as earlier today");
});

test("weightNote: only the calm line with nothing to compare", () => {
  assert.equal(weightNote({ value: 77, now }), "Daily ups and downs are normal; the trend is what counts.");
});
