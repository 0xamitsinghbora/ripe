import assert from "node:assert/strict";
import { test } from "node:test";
import { calorieWeekNote } from "./calorieWeekNote";

const NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const week = (...values: (number | null)[]) => values.map((value, i) => ({ name: NAMES[i], value }));

test("nothing but today logged: no verdict yet", () => {
  assert.match(calorieWeekNote(week(null, null, null, null, null, null, 1200), 2100), /^Log a full day/);
  assert.match(calorieWeekNote([], 2100), /^Log a full day/);
});

test("one day over, the week on track", () => {
  assert.equal(
    calorieWeekNote(week(2050, 2000, 2100, 2350, 2080, 2050, 600), 2100),
    "Wednesday was 250 over. The week is still on track.",
  );
});

test("three low days in a row", () => {
  assert.equal(
    calorieWeekNote(week(2100, 2100, 2100, 1500, 1600, 1400, 300), 2100),
    "Under target 3 days running. Try to eat closer to 2,100.",
  );
});

test("a gap in the last three days isn't three days running", () => {
  assert.doesNotMatch(calorieWeekNote(week(null, null, null, 1500, null, 1400, 300), 2100), /running/);
});

test("over, under and on target", () => {
  assert.match(calorieWeekNote(week(2500, 2500, 2500, 2500, 2500, 2500, 0), 2100), /^About 400 a day over/);
  assert.match(calorieWeekNote(week(2100, 1500, 2100, 1500, 2100, 1900, 0), 2100), /^About 233 a day under/);
  assert.equal(calorieWeekNote(week(2100, 2050, 2110, null, 2100, 2080, 900), 2100), "Right on target this week.");
});

test("no target doesn't divide by zero", () => {
  assert.equal(calorieWeekNote(week(2100, null, null, null, null, null, 0), 0), "Every day you log makes this clearer.");
});
