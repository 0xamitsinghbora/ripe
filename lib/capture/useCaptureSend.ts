import { useRouter } from "expo-router";
import { useState } from "react";
import { Keyboard } from "react-native";
import { Toast } from "@/components/ui/Toast";
import { trackEvent } from "@/lib/analytics";
import { handleAuthRequiredError } from "@/lib/auth/authModalBus";
import { addWeighIn, removeWeighIn } from "@/lib/db/repositories/bodyweightRepository";
import { copyMeal, logFood } from "@/lib/db/repositories/foodShortcutsRepository";
import { deleteMeal, getMealsBetween } from "@/lib/db/repositories/mealRepository";
import { getProfile } from "@/lib/db/repositories/profileRepository";
import { logRecipe } from "@/lib/db/repositories/recipeRepository";
import { isQueuedTextMeal } from "@/lib/db/repositories/textMealQueueRepository";
import { logDescriptionMeal } from "@/lib/meal/logDescriptionMeal";
import { mealTypeForTime, mealTypeLabel } from "@/lib/meal/mealTypes";
import { calculateDayTotals } from "@/lib/nutrition/calculateDayTotals";
import { formatFluidParts, getHydrationTarget, logHydration, removeHydrationLog } from "@/lib/nutrition/hydration";
import { getPaywallGateReason } from "@/lib/pricing/entitlementStore";
import { dayOf, isLogged, wakingDayEnd, wakingDayStart } from "@/lib/progress/streaks";
import { haptic } from "@/lib/ui/haptics";
import { weightInUnit } from "@/lib/units/conversions";
import useMeasurementSystem from "@/lib/units/useMeasurementSystem";
import useWeightUnit from "@/lib/units/useWeightUnit";
import logError from "@/lib/utils/logError";
import { dayRollover, type MealType } from "@/shared/domain";
import { classifyCapture } from "./classifyCapture";
import { loggedMessage } from "./loggedMessage";
import type { SuggestionSource } from "./suggestions";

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
export function showMealLogged(mealId: string, slot: MealType): void {
  const action = {
    label: "Undo",
    onPress: () => {
      deleteMeal(mealId);
    },
  };
  haptic.success();
  if (isQueuedTextMeal(mealId)) {
    Toast.show({ text: "Saved. We'll count it when you're back online.", action });
    return;
  }
  const { data, targets } = getProfile();
  const what = mealTypeLabel(slot, dayRollover(data));
  Toast.show({ text: loggedMessage(what, eatenToday(), targets.calories), variant: "success", action });
}

/**
 * What the capture bar does with a line of text or a tapped suggestion.
 * `send` resolves to true when the text was used, so the bar can clear it;
 * on any failure the text stays.
 */
export default function useCaptureSend() {
  const router = useRouter();
  const unit = useWeightUnit();
  const system = useMeasurementSystem();
  const [sending, setSending] = useState(false);

  const logMeal = async (text: string): Promise<boolean> => {
    const slot = currentSlot();
    setSending(true);
    try {
      showMealLogged(await logDescriptionMeal({ description: text, mealType: slot, discardOnFailure: true }), slot);
      return true;
    } catch (error) {
      if (handleAuthRequiredError(error, "Sign in to log meals by typing them.")) return false;
      if (getPaywallGateReason(error)) {
        router.push({ pathname: "/app/(settings)/pro", params: { reason: "quota" } });
        return false;
      }
      Toast.show({ text: "Couldn't log that. Check your connection and try again.", variant: "error" });
      return false;
    } finally {
      setSending(false);
    }
  };

  const logWeight = (kg: number) => {
    const id = addWeighIn({ at: Date.now(), kg });
    trackEvent("bodyweight_logged", { unit, source: "manual", count: 1 });
    haptic.success();
    Toast.show({
      text: `Weight saved · ${weightInUnit(kg, unit)} ${unit}`,
      variant: "success",
      action: {
        label: "Undo",
        onPress: () => {
          removeWeighIn(id);
        },
      },
    });
  };

  const logWater = (ml: number) => {
    const log = logHydration(ml);
    const { data } = getProfile();
    const targetMl = getHydrationTarget(data?.weight, data?.sex);
    trackEvent("water_logged", {
      amount_ml: ml,
      total_ml: Math.round(log.totalMl),
      target_ml: targetMl,
      goal_reached: log.totalMl >= targetMl,
      source: "capture_bar",
    });
    haptic.success();
    const total = formatFluidParts(log.totalMl, system);
    const target = formatFluidParts(targetMl, system);
    // "1.7 of 2.5 L", but "500 ml of 2.5 L".
    const totalUnit = total.unit === target.unit ? "" : ` ${total.unit}`;
    const entryId = log.entries[0].id;
    Toast.show({
      text: `Water added · ${total.value}${totalUnit} of ${target.value} ${target.unit}`,
      variant: "success",
      action: {
        label: "Undo",
        onPress: () => {
          removeHydrationLog(entryId);
        },
      },
    });
  };

  const send = async (input: string): Promise<boolean> => {
    if (sending) return false;
    const capture = classifyCapture(input, unit);
    if (capture.kind === "empty") return false;
    Keyboard.dismiss();
    switch (capture.kind) {
      case "meal":
        return logMeal(capture.text);
      case "weight":
        logWeight(capture.kg);
        return true;
      case "water":
        logWater(capture.ml);
        return true;
      case "question":
        router.push({ pathname: "/app/(coach)/coach", params: { q: capture.text } });
        return true;
      case "set":
        router.push({ pathname: "/app/(workout)/voice-log", params: { text: capture.text } });
        return true;
    }
  };

  const logSuggestion = (source: SuggestionSource): boolean => {
    const slot = currentSlot();
    try {
      const mealId =
        source.type === "meal"
          ? copyMeal(source.mealId, slot)
          : source.type === "recipe"
            ? logRecipe(source.recipeId, slot)
            : logFood(source.item, slot);
      Keyboard.dismiss();
      showMealLogged(mealId, slot);
      return true;
    } catch (error) {
      logError("Capture suggestion error", error);
      Toast.show({ text: "Couldn't log that. Please try again.", variant: "error" });
      return false;
    }
  };

  return { send, sending, logSuggestion };
}
