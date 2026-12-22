import assert from "node:assert/strict";
import { test } from "node:test";
import { computeHydrationTarget } from "./hydrationTarget";

void test("applies +15% climate uplift only in warm regions and enforces floor/cap", () => {
  // India vs temperate country (US/GB)
  assert.equal(computeHydrationTarget(70, "male", { country: "IN" }), 2800);
  assert.equal(computeHydrationTarget(70, "male", { country: "US" }), 2450);

  // Extremes capped & floored safely
  assert.equal(computeHydrationTarget(120, "male", { country: "IN" }), 4000);
  assert.equal(computeHydrationTarget(42, "female", { country: "IN" }), 1800);
  assert.equal(computeHydrationTarget(45, "male", { country: "US" }), 2000);

  // Maternity adds extra fluid above floor/cap
  assert.equal(computeHydrationTarget(60, "female", { country: "US", maternity: "pregnant" }), 2400);
  assert.equal(computeHydrationTarget(60, "female", { country: "US", maternity: "breastfeeding" }), 2800);
  assert.equal(computeHydrationTarget(120, "female", { country: "IN", maternity: "breastfeeding" }), 4500);

  // Cycle-phase water boost (ISSUE-0093) respects bounds and rounding
  assert.equal(computeHydrationTarget(60, "female", { country: "US", phaseWaterMl: 200 }), 2300);
  assert.equal(computeHydrationTarget(60, "female", { country: "US", phaseWaterMl: 250 }), 2350);
  assert.equal(computeHydrationTarget(120, "female", { country: "IN", phaseWaterMl: 250 }), 4000);
});
