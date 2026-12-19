import { Toast } from "@/components/ui/Toast";
import { getDayTargets } from "@/lib/db/repositories/dayTargetRepository";
import { deleteMeal, getAllMeals, getMealsBetween } from "@/lib/db/repositories/mealRepository";
import { getProfile } from "@/lib/db/repositories/profileRepository";
import { isQueuedTextMeal } from "@/lib/db/repositories/textMealQueueRepository";
import { loggedMessage } from "@/lib/capture/loggedMessage";
import { mealTypeLabel } from "@/lib/meal/mealTypes";
import { slotAt } from "@/lib/meal/slotAt";
import { calculateDayTotals } from "@/lib/nutrition/calculateDayTotals";
import { dayTargetOf } from "@/lib/nutrition/dayTarget";
import { dayOf, isLogged, wakingDayEnd, wakingDayStart } from "@/lib/progress/streaks";
import { haptic } from "@/lib/ui/haptics";
import { dayRollover, type Meal, type MealType } from "@/shared/domain";

function loggedToday(): Meal[] {
  const rollover = dayRollover(getProfile().data);
  const day = dayOf(Date.now(), rollover);
  return getMealsBetween(wakingDayStart(day, rollover), wakingDayEnd(day, rollover)).filter(isLogged);
}

/** The meal slot it is now, on the user's own day. */
export function currentSlot(): MealType {
  return slotAt(new Date(), getAllMeals(), dayRollover(getProfile().data));
}

function eatenToday(): number {
  return calculateDayTotals(loggedToday()).macros.calories;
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
  const profile = getProfile();
  const rollover = dayRollover(profile.data);
  const what = mealTypeLabel(slot, rollover);
  const target = dayTargetOf(profile, getDayTargets(), dayOf(Date.now(), rollover));
  Toast.show({ text: loggedMessage(what, eatenToday(), target), variant: "success", action });
}
