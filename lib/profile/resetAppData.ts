import { deleteCycleData } from "@/lib/body/cycleStore";
import { deleteActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { deleteActiveWorkoutPlan } from "@/lib/db/repositories/workoutPlanRepository";
import { resetFavouriteFoods } from "@/lib/db/repositories/foodShortcutsRepository";
import { resetMeals } from "@/lib/db/repositories/mealRepository";
import { resetPlanLog } from "@/lib/db/repositories/planLogRepository";
import { resetProfile } from "@/lib/db/repositories/profileRepository";
import { resetRecipes } from "@/lib/db/repositories/recipeRepository";
import { resetPersonal } from "@/lib/food/personal";
import { resetMealRecipes } from "@/lib/mealPlan/mealRecipes";
import { clearChecked } from "@/lib/mealPlan/shoppingChecked";
import { clearTravelBackups } from "@/lib/travel/travelMode";

const RESET_AFTER_DIALOG_MS = 300;

/**
 * Wipes all on-device user data after the AlertDialog exit animation finishes.
 *
 * Waits 300 ms (the dialog exit animation is 200 ms) because resetting at once
 * unmounts the dialog mid-animation along with the whole app stack, which
 * crashed Fabric on Android (`ViewGroup.dispatchGetDisplayList` NPE).
 * Navigation is left to `AppLayout`'s `<Redirect href="/onboarding">`, which
 * fires once the profile is cleared — a second `router.replace` raced it.
 */
export function scheduleAppDataReset(callbacks: {
  resetWorkoutData: () => void;
  resetWorkoutSessions: () => void;
}): void {
  setTimeout(() => {
    resetMeals();
    resetPlanLog();
    resetRecipes();
    resetFavouriteFoods();
    clearChecked();
    resetMealRecipes();
    // Saved katoris and remembered corrections (ISS-041, ISS-042).
    resetPersonal();
    // The period log (ISS-031).
    deleteCycleData();
    // Plans belong to the previous profile; leaving them in place showed old
    // plans and ran swaps against stale answers (ISS-035).
    deleteActiveMealPlan();
    deleteActiveWorkoutPlan();
    clearTravelBackups();
    callbacks.resetWorkoutData();
    callbacks.resetWorkoutSessions();
    resetProfile();
  }, RESET_AFTER_DIALOG_MS);
}
