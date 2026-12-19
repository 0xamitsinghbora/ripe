import assert from "node:assert/strict";
import { test } from "node:test";
import { dayTargetOf } from "./dayTarget";

const DAY = new Date(2026, 11, 1).getTime();
const profile = { targets: { calories: 1800, protein: 100, carbs: 200, fat: 60 } };

test("dayTargetOf: the plain target when nothing moves the day", () => {
  assert.equal(dayTargetOf(profile, { adjustments: [] }, DAY), 1800);
});

test("dayTargetOf: a paused plan counts the pause's calories", () => {
  const pause = { from: DAY, until: DAY + 3 * 86_400_000, reason: "busy" as const, maintenanceKcal: 2240 };
  assert.equal(dayTargetOf(profile, { adjustments: [], pause }, DAY), 2240);
});
