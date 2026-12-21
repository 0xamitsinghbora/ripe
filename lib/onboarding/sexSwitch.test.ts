import assert from "node:assert/strict";
import { test } from "node:test";
import type { ProfileData } from "@/shared/domain";
import { applySexSelection } from "./sexSwitch";

void test("switching sex clears sex-specific fields and removes pcos for male", () => {
  const female: Partial<ProfileData> = {
    sex: "female",
    pushups: 2,
    resistanceTrainingExperience: "intermediate",
    trouser: { size: 28, weight: 62 },
    look: { key: "average", weight: 62 },
    goalBodyFat: 23,
    goalExtraMuscle: 1.2,
    maternity: "pregnant",
    menopauseStage: "perimenopause",
    lifestyleConditions: ["pcos", "prediabetes"],
  };

  // Re-selecting same sex preserves answers.
  const same = applySexSelection(female, "female");
  assert.equal(same.pushups, 2);
  assert.equal(same.goalBodyFat, 23);
  assert.deepEqual(same.lifestyleConditions, ["pcos", "prediabetes"]);

  // Switching to male clears all sex-specific fields and drops pcos.
  const male = applySexSelection(female, "male");
  assert.equal(male.sex, "male");
  assert.equal(male.pushups, undefined);
  assert.equal(male.resistanceTrainingExperience, undefined);
  assert.equal(male.trouser, undefined);
  assert.equal(male.look, undefined);
  assert.equal(male.goalBodyFat, undefined);
  assert.equal(male.goalExtraMuscle, undefined);
  assert.equal(male.maternity, undefined);
  assert.equal(male.menopauseStage, undefined);
  assert.deepEqual(male.lifestyleConditions, ["prediabetes"]);
});
