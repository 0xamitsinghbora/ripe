import assert from "node:assert/strict";
import { test } from "node:test";
import { getLookForFat } from "@/shared/body/assessBody";
import { realisticPreviewBodyFat, realisticPreviewMuscle } from "./previewBodyFat";

test("prevents shredded/fit preview for male Slim at BMI 27.5 (82 -> 75 kg, 165 cm)", () => {
  const adjusted = realisticPreviewBodyFat("male", 18, 27.5);
  assert.equal(getLookForFat("male", adjusted), "average");
});

test("keeps fit preview for male at BMI 25.5", () => {
  const adjusted = realisticPreviewBodyFat("male", 14, 25.5);
  assert.equal(getLookForFat("male", adjusted), "fit");
});

test("preserves exact target body fat at healthy BMI", () => {
  assert.equal(realisticPreviewBodyFat("male", 13.5, 22.8), 13.5);
  assert.equal(realisticPreviewBodyFat("male", 13.5), 13.5);
});

test("keeps female Toned preview realistic at BMI 24.2 (62 -> 56 kg, 152 cm)", () => {
  assert.equal(getLookForFat("female", realisticPreviewBodyFat("female", 21.5, 24.2)), "fit");
  assert.equal(realisticPreviewMuscle("female", "intermediate", 24.2), "beginner");
  assert.equal(realisticPreviewMuscle("female", "intermediate", 21.5), "intermediate");
});
