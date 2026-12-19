import { Toast } from "@/components/ui/Toast";
import { deleteMeal, getMealsBetween } from "@/lib/db/repositories/mealRepository";
import { getProfile } from "@/lib/db/repositories/profileRepository";
import { isQueuedTextMeal } from "@/lib/db/repositories/textMealQueueRepository";
import { loggedMessage } from "@/lib/capture/loggedMessage";
import { mealTypeForTime, mealTypeLabel } from "@/lib/meal/mealTypes";
import { calculateDayTotals } from "@/lib/nutrition/calculateDayTotals";
import { dayOf, isLogged, wakingDayEnd, wakingDayStart } from "@/lib/progress/streaks";
import { haptic } from "@/lib/ui/haptics";
import { dayRollover, type MealType } from "@/shared/domain";

/** The meal slot it is now, on the user's own day. */
export function currentSlot(): MealType {
  return mealTypeForTime(new Date(), dayRollover(getProfile().data));
}

function eatenToday(): number {
  const rollover = dayRollover(getProfile().data);
  const day = dayOf(Date.now(), rollover);
  const meals = getMealsBetween(wakingDayStart(day, rollover), wakingDayEnd(day, rollover));
  return calculateDayTotals(meals.filter(isLogged)).macros.calories;
}

/** "Dinner logged · 370 kcal left", with Undo. For any meal that was just saved. */
export function showMealLogged(
  mealId: string,
  slot: MealType,
  undo: () => void = () => {
    deleteMeal(mealId);
  },
): void {
  const action = { label: "Undo", onPress: undo };
  haptic.success();
  if (isQueuedTextMeal(mealId)) {
    Toast.show({ text: "Saved. We'll count it when you're back online.", action });
    return;
  }
  const { data, targets } = getProfile();
  const what = mealTypeLabel(slot, dayRollover(data));
  Toast.show({ text: loggedMessage(what, eatenToday(), targets.calories), variant: "success", action });
}
