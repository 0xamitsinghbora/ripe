import assert from "node:assert/strict";
import { test } from "node:test";
import { dailyNutrientTargets } from "@/shared/plans/nutrients";
import { proteinPerKg } from "@/shared/nutrition/computeProteinTarget";

void test("perimenopause and menopause adjust bone/protein/iron targets", () => {
  const regularProtein = proteinPerKg({
    sex: "female",
    age: 46,
    activityLevel: "sedentary",
    liftingExperience: "none",
    goal: "maintain",
  });
  const periProtein = proteinPerKg({
    sex: "female",
    age: 46,
    activityLevel: "sedentary",
    liftingExperience: "none",
    goal: "maintain",
    menopauseStage: "perimenopause",
  });
  assert.ok(regularProtein < 1.0);
  assert.equal(periProtein, 1.2);
  assert.equal(
    proteinPerKg({
      sex: "female",
      age: 54,
      activityLevel: "sedentary",
      liftingExperience: "none",
      goal: "maintain",
      menopauseStage: "menopause",
    }),
    1.2
  );

  const periMicros = dailyNutrientTargets({ sex: "female", weightKg: 60, kcal: 1600, menopauseStage: "perimenopause" });
  const menoMicros = dailyNutrientTargets({ sex: "female", weightKg: 60, kcal: 1600, menopauseStage: "menopause" });
  assert.equal(periMicros.calcium?.min, 1100);
  assert.equal(periMicros.vitD?.min, 20);
  assert.equal(periMicros.iron?.min, 29);
  assert.equal(menoMicros.calcium?.min, 1200);
  assert.equal(menoMicros.vitD?.min, 20);
  assert.equal(menoMicros.iron?.min, 19);
});
