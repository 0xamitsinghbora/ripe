import assert from "node:assert/strict";
import { test } from "node:test";
import {
  displayedWeeklyRateKg,
  formatShownAmount,
  goalBreakdown,
  shownDecimalGap,
  shownWholeDelta,
} from "./goalDisplay";

void test("shownWholeDelta matches rounded start and goal weights (no half-rounding drift)", () => {
  // 82 kg -> 74.5 kg displays as 82 kg -> 75 kg, so the delta is -7 kg, not -8 kg.
  assert.equal(shownWholeDelta(82, 74.5, "metric"), -7);
  assert.equal(shownWholeDelta(82.4, 74.6, "metric"), -7);
  assert.equal(shownWholeDelta(62, 56, "metric"), -6);
  assert.equal(shownWholeDelta(50, 56.5, "metric"), 7);
  // Imperial uses rounded lbs endpoints.
  assert.equal(shownWholeDelta(82, 74.5, "imperial"), Math.round(74.5 * 2.20462) - Math.round(82 * 2.20462));
});

void test("goalBreakdown always satisfies fat + muscle === round(target) - round(start)", () => {
  // Male slim: 82 -> 74.5 (0 muscle) => -7 kg fat, not -8 kg fat.
  assert.deepEqual(
    goalBreakdown({ startKg: 82, targetWeightKg: 74.5, muscleKg: 0, fatKg: -7.5, system: "metric" }),
    { net: -7, muscle: 0, fat: -7 },
  );
  // Female toned: 62 -> 56 (+1.6 muscle, -7.6 fat) => -8 fat, +2 muscle, net -6.
  assert.deepEqual(
    goalBreakdown({ startKg: 62, targetWeightKg: 56, muscleKg: 1.6, fatKg: -7.6, system: "metric" }),
    { net: -6, muscle: 2, fat: -8 },
  );
  // Recomp holding whole weight steady while building muscle.
  assert.deepEqual(
    goalBreakdown({ startKg: 62, targetWeightKg: 62, muscleKg: 1.4, fatKg: -1.4, system: "metric" }),
    { net: 0, muscle: 1, fat: -1 },
  );
  // Gain: muscle + fat sums to net.
  assert.deepEqual(
    goalBreakdown({ startKg: 50, targetWeightKg: 56, muscleKg: 4.2, fatKg: 1.8, system: "metric" }),
    { net: 6, muscle: 4, fat: 2 },
  );
  // Sub-threshold muscle (< 0.5 kg) is omitted and folded into fat to stay exact.
  assert.deepEqual(
    goalBreakdown({ startKg: 70, targetWeightKg: 65, muscleKg: 0.3, fatKg: -5.3, system: "metric" }),
    { net: -5, muscle: 0, fat: -5 },
  );
  // Tiny sub-kg change rounds to zero across the board.
  assert.deepEqual(
    goalBreakdown({ startKg: 62.2, targetWeightKg: 61.8, muscleKg: 0.2, fatKg: -0.6, system: "metric" }),
    { net: 0, muscle: 0, fat: 0 },
  );
});

void test("displayedWeeklyRateKg matches planned rate normally and gap rate when floored", () => {
  // Normal cut: 0.574 kg/wk vs -635 kcal gap (implied 0.577) stays at planned 0.574 (rounds to 0.6 kg).
  assert.equal(displayedWeeklyRateKg(0.574, -635), 0.574);
  // Floored cut: 0.574 kg/wk planned, -150 kcal actual gap => implied ~0.136 kg/wk.
  const floored = displayedWeeklyRateKg(0.574, -150);
  assert.ok(Math.abs(floored - (150 * 7) / 7700) < 1e-9);
  // Handles positive surplus gap symmetrically.
  assert.equal(displayedWeeklyRateKg(0.25, 275), 0.25);
});

void test("shownDecimalGap and formatShownAmount match 1-decimal endpoints", () => {
  // Female checkpoint: 62 -> 60.5 kg.
  assert.equal(shownDecimalGap(62, 60.5, "metric"), 1.5);
  assert.equal(formatShownAmount(1.5, "metric"), "1.5 kg");
  // Endpoints that round differently at 1 decimal: 62.06 -> 62.1, 60.54 -> 60.5 => gap 1.6 (not 1.5).
  assert.equal(shownDecimalGap(62.06, 60.54, "metric"), 1.6);
  // Imperial formatting.
  assert.equal(formatShownAmount(3.3, "imperial"), "3.3 lbs");
  assert.equal(formatShownAmount(2, "metric"), "2 kg");
});
