import { useRouter } from "expo-router";
import { useState } from "react";
import { Keyboard } from "react-native";
import { Toast } from "@/components/ui/Toast";
import { trackEvent } from "@/lib/analytics";
import { ApiRequestError } from "@/lib/api/errors";
import { handleAuthRequiredError } from "@/lib/auth/authModalBus";
import { copyMeal, logFood } from "@/lib/db/repositories/foodShortcutsRepository";
import { getProfile } from "@/lib/db/repositories/profileRepository";
import { logRecipe } from "@/lib/db/repositories/recipeRepository";
import { logDescriptionMeal } from "@/lib/meal/logDescriptionMeal";
import { currentSlot, showMealLogged } from "@/lib/meal/mealLogged";
import { formatFluidParts, getHydrationTarget, logHydration, removeHydrationLog } from "@/lib/nutrition/hydration";
import { getPaywallGateReason } from "@/lib/pricing/entitlementStore";
import { haptic } from "@/lib/ui/haptics";
import { saveWeight } from "@/lib/body/saveWeight";
import { canLogPeriod } from "@/lib/body/cycle";
import useMeasurementSystem from "@/lib/units/useMeasurementSystem";
import useWeightUnit from "@/lib/units/useWeightUnit";
import logError from "@/lib/utils/logError";
import { classifyCapture } from "./classifyCapture";
import type { SuggestionSource } from "./suggestions";

/**
 * What the capture bar does with a line of text or a tapped suggestion.
 * `send` resolves to true when the text was used, so the bar can clear it;
 * on any failure the text stays.
 */
export default function useCaptureSend(options?: { onOpenPeriod?: () => void }) {
  const router = useRouter();
  const unit = useWeightUnit();
  const system = useMeasurementSystem();
  const [sending, setSending] = useState(false);

  /** Opens the coach, asking `text` when there is any. */
  const askCoach = (text = "") => {
    Keyboard.dismiss();
    const q = text.trim();
    router.push({ pathname: "/app/(coach)/coach", params: q ? { q } : {} });
  };

  /** Reads and logs a typed meal. False when it wasn't logged; the reason has been shown. */
  const logMeal = async (text: string, slot = currentSlot()): Promise<boolean> => {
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
      // The server answered, but there was no food in the words.
      if (!(error instanceof ApiRequestError) || error.code === "not_food") {
        Toast.show({
          text: "Couldn't find any food in that, so nothing was logged.",
          action: {
            label: "Ask coach",
            onPress: () => {
              askCoach(text);
            },
          },
        });
        return false;
      }
      Toast.show({ text: "Couldn't log that. Check your connection and try again.", variant: "error" });
      return false;
    } finally {
      setSending(false);
    }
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
        saveWeight(capture.kg, unit);
        return true;
      case "water":
        logWater(capture.ml);
        return true;
      case "period":
        if (!canLogPeriod(getProfile().data)) {
          askCoach(input);
          return true;
        }
        options?.onOpenPeriod?.();
        return true;
      case "question":
        askCoach(capture.text);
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
      Toast.show({ text: "Couldn't log that. Try again.", variant: "error" });
      return false;
    }
  };

  return { send, sending, logSuggestion, logMeal, askCoach };
}
