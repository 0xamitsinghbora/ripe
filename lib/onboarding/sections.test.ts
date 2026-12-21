import assert from "node:assert/strict";
import { test } from "node:test";
import { ONBOARDING_SECTIONS, sectionForStep } from "./sections";

void test("steps map to their section in order", () => {
  assert.deepEqual(sectionForStep("sex"), { index: 0, label: "About you" });
  assert.deepEqual(sectionForStep("skin"), { index: 0, label: "About you" });
  assert.deepEqual(sectionForStep("waist"), { index: 0, label: "About you" });
  assert.deepEqual(sectionForStep("daily-movement"), { index: 1, label: "Your week" });
  assert.deepEqual(sectionForStep("injuries"), { index: 2, label: "Training" });
  assert.deepEqual(sectionForStep("goal"), { index: 3, label: "Goal" });
  assert.equal(ONBOARDING_SECTIONS.length, 4);
});

void test("steps outside the questions have no section", () => {
  for (const key of ["welcome", "creating-plan", "reminders", "save", "toString", null, undefined]) {
    assert.equal(sectionForStep(key), undefined);
  }
});
