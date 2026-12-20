import assert from "node:assert/strict";
import test from "node:test";
import { chartTicks } from "./chartTicks";

test("chartTicks: round steps that hold every value", () => {
  assert.deepEqual(chartTicks(68.2, 71.9, 0.1).ticks, [68, 69, 70, 71, 72]);
  assert.deepEqual(chartTicks(0, 2100, 1).ticks, [0, 1000, 2000, 3000]);
});

test("chartTicks: a tiny range never repeats a label", () => {
  const { ticks } = chartTicks(68.01, 68.03, 0.1);
  const labels = ticks.map((t) => t.toFixed(1));
  assert.equal(new Set(labels).size, labels.length);
  assert.deepEqual(ticks, [68, 68.1]);
});

test("chartTicks: five lines at most, and the ends cover the data", () => {
  for (const [min, max] of [[67.75, 68.2], [1, 9.9], [-3, 4], [99, 1203], [0.1, 0.2]]) {
    const { lo, hi, ticks } = chartTicks(min, max, 0.1);
    assert.ok(ticks.length >= 2 && ticks.length <= 5, `${min}..${max}: ${ticks.join()}`);
    assert.ok(lo <= min && hi >= max);
  }
});

test("chartTicks: one value gets room on both sides", () => {
  const { lo, hi } = chartTicks(70, 70, 0.1);
  assert.ok(lo < 70 && hi > 70);
  assert.ok(chartTicks(0, 0, 1).hi > 0);
});
