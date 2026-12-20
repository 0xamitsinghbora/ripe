import { applyPlanUpdate, completeOnboarding, getProfile, updateProfileData } from "@/lib/db/repositories/profileRepository";
import { addWeighIns, resetWeighIns } from "@/lib/db/repositories/bodyweightRepository";
import { moveMeal, resetMeals } from "@/lib/db/repositories/mealRepository";
import { resetMilestones } from "@/lib/db/repositories/milestoneRepository";
import { resetMoments } from "@/lib/db/repositories/momentsRepository";
import { resetSkippedDays } from "@/lib/db/repositories/skippedDaysRepository";
import { saveActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { saveActiveWorkoutPlan } from "@/lib/db/repositories/workoutPlanRepository";
import { logManualMeal } from "@/lib/meal/logManualMeal";
import { generatePersonalizedMealPlan } from "@/lib/mealPlan/generateMealPlan";
import { generatePersonalizedWorkoutPlan } from "@/lib/workout/generateWorkoutPlan";
import { DAY_MS } from "@/shared/math";
import {
  AWAY_MEAL_DAYS,
  E2E_TEST_MEAL,
  e2eProfileData,
  MILESTONE_WEIGH_INS,
  PLATEAU_WEIGH_INS,
  type SeedFixture,
} from "./seedFixtures";

/** The test breakfast, logged at 8:30 that many days ago. */
function logBreakfast(now: number, daysAgo: number): void {
  const at = new Date(now - daysAgo * DAY_MS);
  const id = logManualMeal({ ...E2E_TEST_MEAL, mealType: "breakfast" });
  moveMeal(id, { mealType: "breakfast", createdAt: at.setHours(8, 30, 0, 0) });
}

function seedWeighIns(now: number, entries: readonly (readonly [number, number])[]): void {
  resetWeighIns();
  addWeighIns(entries.map(([daysAgo, kg]) => ({ at: now - daysAgo * DAY_MS, kg })));
}

/**
 * Writes the requested fixtures through the same repositories and generators
 * the screens use, so seeded state looks exactly like state made by hand.
 */
export async function applySeed(fixtures: SeedFixture[]): Promise<void> {
  const now = Date.now();
  for (const fixture of fixtures) {
    switch (fixture) {
      case "onboarded":
        completeOnboarding({ data: e2eProfileData(now) });
        break;
      case "meal":
        logManualMeal({ ...E2E_TEST_MEAL });
        break;
      case "meal-plan": {
        const profile = getProfile();
        const plan = await generatePersonalizedMealPlan({
          dietaryPreference: "vegetarian",
          allergies: [],
          monthlyBudget: "moderate",
          targetCalories: profile.targets.calories,
          profile: profile.data,
        });
        saveActiveMealPlan(plan);
        break;
      }
      case "workout-plan": {
        const plan = await generatePersonalizedWorkoutPlan({
          fitnessLevel: "beginner",
          daysPerWeek: 4,
          goal: "fat_loss",
          profile: getProfile().data,
        });
        saveActiveWorkoutPlan(plan);
        break;
      }
      case "away":
        resetMeals();
        resetMoments();
        resetSkippedDays();
        for (const daysAgo of AWAY_MEAL_DAYS) logBreakfast(now, daysAgo);
        break;
      case "plateau":
        for (let daysAgo = 1; daysAgo <= 14; daysAgo++) logBreakfast(now, daysAgo);
        seedWeighIns(now, PLATEAU_WEIGH_INS);
        break;
      case "milestone":
        resetMilestones();
        seedWeighIns(now, MILESTONE_WEIGH_INS);
        break;
      case "no-consent": {
        // Someone who set up Ripe before onboarding asked.
        const { data } = getProfile();
        if (data) updateProfileData({ ...data, healthConsentAt: undefined });
        break;
      }
      case "goal-reached": {
        resetMoments();
        const { data, targets } = getProfile();
        if (!data) break;
        const calories = targets.calories + 400;
        applyPlanUpdate({
          data: { ...data, goal: "maintain", goalReachedAt: now, maintainAroundKg: data.weight },
          targets: { ...targets, calories },
          notice: {
            kind: "goal",
            weight: data.weight,
            fromKcal: targets.calories,
            toKcal: calories,
            isMeasured: false,
          },
        });
        break;
      }
    }
  }
}
