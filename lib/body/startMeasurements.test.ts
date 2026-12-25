import assert from "node:assert/strict";
import { test } from "node:test";
import type { ProfileData } from "@/shared/domain";
import { formatSavedWaist, savedWaist, startMeasurements } from "./startMeasurements";

const malePersona = {
  sex: "male",
  birthDate: new Date(1998, 0, 1).getTime(),
  height: 1.65,
  weight: 82,
  resistanceTrainingExperience: "beginner",
  measurementSystem: "metric",
  trouser: { size: 34, weight: 82 },
} as unknown as ProfileData;

const femalePersona = {
  sex: "female",
  birthDate: new Date(2000, 0, 1).getTime(),
  height: 1.52,
  weight: 62,
  resistanceTrainingExperience: "beginner",
  measurementSystem: "metric",
  trouser: { size: 27, weight: 62 },
} as unknown as ProfileData;

void test("savedWaist distinguishes male jeans size from female/measured setup waist", () => {
  assert.deepEqual(savedWaist(malePersona), { cm: 86, source: "jeans" });
  assert.deepEqual(savedWaist(femalePersona), { cm: 69, source: "setup" });
  assert.deepEqual(
    savedWaist({ ...malePersona, trouser: { size: 34, weight: 82, measured: true } }),
    { cm: 86, source: "setup" },
  );
  assert.deepEqual(
    savedWaist({ ...femalePersona, measurementSystem: "imperial" }),
    { cm: 69, source: "jeans" },
  );
});

void test("formatSavedWaist converts cleanly to metric and imperial with accurate source labels", () => {
  const maleWaist = savedWaist(malePersona)!;
  const femaleWaist = savedWaist(femalePersona)!;
  assert.equal(formatSavedWaist(maleWaist, "metric"), "86 cm (jeans)");
  assert.equal(formatSavedWaist(maleWaist, "imperial"), "34 in (jeans)");
  assert.equal(formatSavedWaist(femaleWaist, "metric"), "69 cm (est.)");
  assert.equal(formatSavedWaist(femaleWaist, "imperial"), "27 in (est.)");
});

void test("tape measurement always beats onboarding jeans size", () => {
  const taped = { ...malePersona, waist: 84 };
  assert.deepEqual(savedWaist(taped), { cm: 84, source: "tape" });
  assert.equal(formatSavedWaist(savedWaist(taped)!, "metric"), "84 cm");
  assert.equal(formatSavedWaist(savedWaist(taped)!, "imperial"), "33 in");
});

void test("savedWaist returns undefined when skipped or stale after >5% weight change", () => {
  assert.equal(savedWaist({ ...malePersona, trouser: undefined }), undefined);
  assert.equal(savedWaist({ ...malePersona, weight: 77 }), undefined);
  assert.equal(savedWaist({ ...malePersona, weight: 87 }), undefined);
});

void test("startMeasurements pre-populates waist from onboarding jeans size instead of height/weight guess", () => {
  assert.equal(startMeasurements(malePersona).waist, 86);
  assert.equal(startMeasurements(femalePersona).waist, 69);

  const withoutTrouser = startMeasurements({ ...malePersona, trouser: undefined });
  assert.notEqual(withoutTrouser.waist, 86);
  assert.equal(Number.isFinite(withoutTrouser.waist), true);

  assert.equal(startMeasurements({ ...malePersona, waist: 88 }).waist, 88);
});
