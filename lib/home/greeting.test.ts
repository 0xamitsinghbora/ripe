import assert from "node:assert/strict";
import { test } from "node:test";
import { greetingFor, isGoodDay, isLateNight } from "./greeting";

const at = (hour: number, minute = 0) => greetingFor(new Date(2026, 11, 1, hour, minute));

test("greetingFor: changes at noon, 5 PM and 4 AM (warm evening greeting at night)", () => {
  assert.equal(at(0), "Good evening");
  assert.equal(at(4), "Good morning");
  assert.equal(at(11, 59), "Good morning");
  assert.equal(at(12), "Good afternoon");
  assert.equal(at(16, 59), "Good afternoon");
  assert.equal(at(17), "Good evening");
  assert.equal(at(20, 59), "Good evening");
  assert.equal(at(21), "Good evening");
  assert.equal(at(23), "Good evening");
});

test("isLateNight: 9 PM to 4 AM", () => {
  assert.equal(isLateNight(new Date(2026, 11, 1, 20, 59)), false);
  assert.equal(isLateNight(new Date(2026, 11, 1, 21)), true);
  assert.equal(isLateNight(new Date(2026, 11, 2, 3, 59)), true);
  assert.equal(isLateNight(new Date(2026, 11, 2, 4)), false);
});

test("isGoodDay: within a tenth of the target, either side", () => {
  assert.equal(isGoodDay(1900, 2100), true);
  assert.equal(isGoodDay(2300, 2100), true);
  assert.equal(isGoodDay(1800, 2100), false);
  assert.equal(isGoodDay(0, 0), false);
});
