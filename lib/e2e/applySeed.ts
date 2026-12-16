import { completeOnboarding, getProfile } from "@/lib/db/repositories/profileRepository";
import { saveActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { saveActiveWorkoutPlan } from "@/lib/db/repositories/workoutPlanRepository";
import { logManualMeal } from "@/lib/meal/logManualMeal";
import { generatePersonalizedMealPlan } from "@/lib/mealPlan/generateMealPlan";
import { generatePersonalizedWorkoutPlan } from "@/lib/workout/generateWorkoutPlan";
import { E2E_TEST_MEAL, e2eProfileData, type SeedFixture } from "./seedFixtures";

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
    }
  }
}
