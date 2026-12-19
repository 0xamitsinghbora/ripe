import assert from "node:assert/strict";
import { test } from "node:test";
import { proteinReason, targetsNote } from "./targetReasons";

void test("protein per kg or per lb", () => {
  assert.equal(proteinReason(110, { weight: 78, measurementSystem: "metric" }), "1.4 g per kg of your weight");
  assert.equal(proteinReason(110, { weight: 78, measurementSystem: "imperial" }), "0.6 g per lb of your weight");
});

void test("the note says what the calories do", () => {
  const range = { min: 1600, max: 3100, maintenance: 2600 };
  assert.equal(
    targetsNote(2050, range, "metric"),
    "Your body uses about 2,600 kcal a day. 2,050 loses about 0.5 kg a week. We won't go below 1,600 for you.",
  );
  assert.match(targetsNote(2600, range, "metric"), /keeps your weight steady/);
  assert.match(targetsNote(2900, range, "metric"), /gains about 0\.3 kg a week/);
});
