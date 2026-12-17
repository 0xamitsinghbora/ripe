import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clampEventDate,
  datePartsToTimestamp,
  daysInMonth,
  defaultEventDate,
  timestampToDateParts,
  validEventDays,
  validEventMonths,
  validEventYears,
} from "./eventDate";

test("defaultEventDate starts 3 months ahead and handles month-end clamping", () => {
  const nov30 = new Date(2026, 10, 30);
  assert.deepEqual(defaultEventDate(nov30), { year: 2027, month: 1, day: 28 });
});

test("daysInMonth accounts for leap years", () => {
  assert.equal(daysInMonth(2028, 1), 29);
  assert.equal(daysInMonth(2027, 1), 28);
});

test("clampEventDate never goes earlier than tomorrow and clamps month-end days", () => {
  const now = new Date(2026, 11, 17);
  assert.deepEqual(clampEventDate({ year: 2026, month: 11, day: 17 }, now), {
    year: 2026,
    month: 11,
    day: 18,
  });
  assert.deepEqual(clampEventDate({ year: 2027, month: 1, day: 31 }, now), {
    year: 2027,
    month: 1,
    day: 28,
  });
});

test("validEventYears, validEventMonths, validEventDays omit all past dates", () => {
  const dec17 = new Date(2026, 11, 17);
  assert.deepEqual(validEventYears(dec17), [2026, 2027, 2028]);
  assert.deepEqual(validEventMonths(2026, dec17), [11]);
  assert.deepEqual(validEventMonths(2027, dec17), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.deepEqual(validEventDays(2026, 11, dec17), [18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31]);
  assert.equal(validEventDays(2027, 0, dec17)[0], 1);
  assert.equal(validEventDays(2027, 0, dec17).length, 31);
});

test("timestamp roundtrip preserves local date parts", () => {
  const parts = { year: 2027, month: 5, day: 14 };
  assert.deepEqual(timestampToDateParts(datePartsToTimestamp(parts)), parts);
});
