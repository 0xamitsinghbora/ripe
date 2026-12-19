import { clearAllApiResponseCaches, clearLastCheckInRecalibrationKey } from "@/lib/api/responseCache";
import { setAnalyticsOptOut, trackEvent } from "@/lib/analytics";
import { signOut } from "@/lib/auth/authClient";
import { deleteCycleData } from "@/lib/body/cycleStore";
import { storage } from "@/lib/storage/mmkv";
import { resetWeighIns } from "@/lib/db/repositories/bodyweightRepository";
import { deleteActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { deleteActiveWorkoutPlan } from "@/lib/db/repositories/workoutPlanRepository";
import { resetFavouriteFoods } from "@/lib/db/repositories/foodShortcutsRepository";
import { resetMeals } from "@/lib/db/repositories/mealRepository";
import { resetProgressPhotos } from "@/lib/db/repositories/progressPhotoRepository";
import { resetTextMealQueue } from "@/lib/db/repositories/textMealQueueRepository";
import { resetDayTargets } from "@/lib/db/repositories/dayTargetRepository";
import { saveFamily } from "@/lib/family/familySync";
import { resetMilestones } from "@/lib/db/repositories/milestoneRepository";
import { resetMoments } from "@/lib/db/repositories/momentsRepository";
import { resetPortionSizes } from "@/lib/db/repositories/portionRepository";
import { resetSkippedDays } from "@/lib/db/repositories/skippedDaysRepository";
import { resetFestivals } from "@/lib/db/repositories/festivalRepository";
import { resetPlanLog } from "@/lib/db/repositories/planLogRepository";
import { resetProfile } from "@/lib/db/repositories/profileRepository";
import { resetRecipes } from "@/lib/db/repositories/recipeRepository";
import { resetPersonal } from "@/lib/food/personal";
import { resetHydration } from "@/lib/nutrition/hydration";
import { resetMealRecipes } from "@/lib/mealPlan/mealRecipes";
import { clearChecked } from "@/lib/mealPlan/shoppingChecked";
import { clearSyncMetadata } from "@/lib/sync/syncPayload";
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
export function scheduleAppDataReset(resetWorkoutSessions: () => void): void {
  setTimeout(() => {
    resetMeals();
    resetTextMealQueue();
    resetDayTargets();
    resetProgressPhotos();
    saveFamily(null);
    resetMilestones();
    resetMoments();
    resetPortionSizes();
    resetSkippedDays();
    resetFestivals();
    resetPlanLog();
    resetRecipes();
    resetFavouriteFoods();
    clearChecked();
    resetMealRecipes();
    clearAllApiResponseCaches(storage);
    clearLastCheckInRecalibrationKey(storage);
    // Saved katoris and remembered corrections.
    resetPersonal();
    // The period log.
    deleteCycleData();
    resetHydration();
    // Plans belong to the previous profile; leaving them in place showed old
    // plans and ran swaps against stale answers.
    deleteActiveMealPlan();
    deleteActiveWorkoutPlan();
    clearTravelBackups();
    resetWeighIns();
    resetWorkoutSessions();
    trackEvent("app_data_reset", {});
    void signOut("reset");
    // Whoever starts over is asked again.
    void setAnalyticsOptOut(true);
    clearSyncMetadata(storage);
    resetProfile();
  }, RESET_AFTER_DIALOG_MS);
}
