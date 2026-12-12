import assert from "node:assert/strict";
import { test } from "node:test";
import { safetyGate } from "@/shared/safety";
import { asksAboutPeriods, withMissedPeriods } from "./periodCheck";
import type { ProfileData } from "@/shared/domain";
import { dailyNutrientTargets } from "@/shared/plans/nutrients";
import { proteinPerKg } from "@/lib/nutrition/computeProteinTarget";

const DAY = 86_400_000;
const now = new Date(2026, 11, 8).getTime();
const woman = {
  sex: "female" as const,
  birthDate: new Date(1998, 4, 1).getTime(),
  goal: "lose" as const,
  activityLevel: "lightly_active" as const,
  pace: "standard" as const,
  safety: [],
};
const started = { targetHistory: [{ at: now - 30 * DAY, kcal: 1500 }] };

void test("a woman on a cut is asked four weeks into the plan, then every four weeks (ISS-031)", () => {
  assert.equal(asksAboutPeriods(woman, started, now), true);
  assert.equal(asksAboutPeriods(woman, { targetHistory: [{ at: now - 10 * DAY, kcal: 1500 }] }, now), false);
  assert.equal(asksAboutPeriods(woman, { ...started, periodsAskedAt: now - 3 * DAY }, now), false);
  assert.equal(asksAboutPeriods(woman, { ...started, periodsAskedAt: now - 29 * DAY }, now), true);
});

void test("only women at risk are asked: a cut or six training days, under 50", () => {
  assert.equal(asksAboutPeriods({ ...woman, sex: "male" }, started, now), false);
  assert.equal(asksAboutPeriods({ ...woman, goal: "maintain" }, started, now), false);
  // Training six days a week counts even at maintenance.
  assert.equal(asksAboutPeriods({ ...woman, goal: "maintain", activityLevel: "very_active" }, started, now), true);
  assert.equal(asksAboutPeriods({ ...woman, birthDate: new Date(1970, 0, 1).getTime() }, started, now), false);
  // Already held steady: nothing more to stop.
  assert.equal(asksAboutPeriods({ ...woman, safety: ["medical_care"] }, started, now), false);
});

void test("stopped periods end the cut: the medical gate, counted once", () => {
  const data = { ...woman, height: 1.6, weight: 52 } as unknown as ProfileData;
  const once = withMissedPeriods(data);
  assert.equal(safetyGate(once), "medical");
  assert.deepEqual(withMissedPeriods(once).safety, ["missed_periods"]);
  // A man can't carry the answer over from before switching.
  assert.equal(safetyGate({ ...once, sex: "male" }), undefined);
});

void test("perimenopause and menopause skip RED-S missed-period alert and adjust bone/protein/iron targets (ISS-031)", () => {
  assert.equal(asksAboutPeriods({ ...woman, menopauseStage: "perimenopause" }, started, now), false);
  assert.equal(asksAboutPeriods({ ...woman, menopauseStage: "menopause" }, started, now), false);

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
      kidneyDisease: true,
    }),
    0.8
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
