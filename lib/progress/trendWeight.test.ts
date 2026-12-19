import assert from "node:assert/strict";
import { test } from "node:test";
import { trendWeightAt, weekWeightChange } from "./trendWeight";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 18);
const day = (ago: number, kg: number) => ({ at: NOW - ago * DAY, kg });

test("trendWeightAt: averages the last seven days only", () => {
  assert.equal(trendWeightAt([day(1, 77), day(3, 78), day(9, 90)], NOW), 77.5);
  assert.equal(trendWeightAt([], NOW), undefined);
});

test("weekWeightChange: this week's average against last week's", () => {
  assert.equal(weekWeightChange([day(9, 77.8), day(8, 77.4), day(2, 77.2), day(0, 77.2)], NOW), -0.4);
});

test("weekWeightChange: needs a weigh-in in both weeks", () => {
  assert.equal(weekWeightChange([day(1, 77)], NOW), undefined);
  assert.equal(weekWeightChange([day(10, 77)], NOW), undefined);
});
