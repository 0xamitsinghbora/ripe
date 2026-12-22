import assert from "node:assert/strict";
import { test } from "node:test";
import computeMacroTargets from "@/shared/nutrition/computeMacroTargets";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";
import { referenceWeight } from "@/shared/nutrition/computeProteinTarget";

void test("fat never drops under 20% of calories (ICMR-NIN), on any goal", () => {
  for (const goal of ["lose", "maintain", "gain"] as const)
    for (const calorieTarget of [1200, 1500, 1943, 2500, 3200])
      for (const weight of [45, 68, 110]) {
        const macros = computeMacroTargets({
          sex: "male",
          age: 30,
          weight,
          bodyFat: 22,
          activityLevel: "lightly_active",
          liftingExperience: "beginner",
          goal,
          calorieTarget,
        });
        const share = (macros.fat * 9) / macrosToKcal(macros);
        assert.ok(share >= 0.2, `${goal} ${calorieTarget} kcal ${weight} kg: ${(share * 100).toFixed(1)}%`);
        if (goal === "lose") {
          const refWeight = referenceWeight("male", weight, 22);
          const expectedFloor = Math.min(refWeight * 0.7, Math.floor((calorieTarget * 0.35) / 9));
          assert.ok(
            macros.fat >= Math.round(expectedFloor) - 1,
            `${calorieTarget} kcal ${weight} kg cut fat ${macros.fat}g < floor (${Math.round(expectedFloor)}g)`,
          );
        }
      }
});
