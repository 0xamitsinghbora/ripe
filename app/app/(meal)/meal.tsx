import MealCheck from "@/components/meal/MealCheck";
import MealDetail from "@/components/meal/MealDetail";
import typeInstead from "@/lib/capture/typeInstead";
import { updateMeal } from "@/lib/db/repositories/mealRepository";
import { isQueuedTextMeal } from "@/lib/db/repositories/textMealQueueRepository";
import { currentSlot, showMealLogged } from "@/lib/meal/mealLogged";
import { MEAL_TYPE_OPTIONS } from "@/lib/meal/mealTypes";
import safeGoBack from "@/lib/ui/safeGoBack";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useWindowDimensions } from "react-native";
import { Toast } from "@/components/ui/Toast";
import logError from "@/lib/utils/logError";
import processLibraryImage from "@/lib/image/processLibraryImage";
import cropImageToAspect from "@/lib/image/cropImageToAspect";
import { getUserLocaleInfo } from "@/lib/units/localization";
import { useMealWithItems } from "@/lib/db/hooks";
import { ApiRequestError } from "@/lib/api/errors";
import { isAuthRequiredError } from "@/lib/auth/authHelpers";
import { openAuthSheet } from "@/lib/auth/authModalBus";
import { analyzeMealPhoto, analyzeMealBarcode, isNotFood, NoNutritionError } from "@/lib/meal/analyzeMeal";
import { getPaywallGateReason } from "@/lib/pricing/entitlementStore";
import { hasOilChoice, oilLevelOf } from "@/lib/food/oilLevel";

export default function MealScreen() {
  const dimensions = useWindowDimensions();
  const router = useRouter();
  const {
    photoUri,
    mealId: initialMealId,
    source,
    barcode,
    slot: slotParam,
  } = useLocalSearchParams<{
    photoUri?: string;
    mealId?: string;
    source?: "camera" | "library";
    barcode?: string;
    /** The meal picked on the camera; the clock decides without one. */
    slot?: string;
  }>();
  const slot = MEAL_TYPE_OPTIONS.find((option) => option.value === slotParam)?.value;

  const [mealId, setMealId] = useState<string | undefined>(initialMealId);
  const startedRef = useRef(false);

  const data = useMealWithItems(mealId);

  const fromCamera = source === "camera";

  const createMealFromPhoto = useCallback(
    async (uri: string) => {
      const croppedUri = fromCamera
        ? await cropImageToAspect({ uri, dimensions })
        : await processLibraryImage(uri);
      const locale = `en-${getUserLocaleInfo().countryCode}`;
      return analyzeMealPhoto(croppedUri, locale);
    },
    [dimensions, fromCamera]
  );

  const createMealFromBarcode = useCallback(async (barcode: string) => {
    const locale = `en-${getUserLocaleInfo().countryCode}`;
    return analyzeMealBarcode(barcode, locale);
  }, []);

  const startMealAnalysis = useCallback(async () => {
    if (
      (!photoUri && !barcode) ||
      initialMealId ||
      startedRef.current ||
      mealId
    )
      return;
    startedRef.current = true;

    try {
      if (photoUri) {
        const id = await createMealFromPhoto(photoUri);
        if (slot) updateMeal(id, { mealType: slot });
        if (isQueuedTextMeal(id)) {
          showMealLogged(id, slot ?? currentSlot());
          router.replace("/app");
          return;
        }
        setMealId(id);
      } else if (barcode) {
        const id = await createMealFromBarcode(barcode);
        if (slot) updateMeal(id, { mealType: slot });
        setMealId(id);
      }
    } catch (e) {
      if (e instanceof NoNutritionError) {
        Toast.show({ text: `Found ${e.productName}, but its nutrition isn't on file. Scan the label on the pack instead.`, variant: "error" });
        router.replace("/app");
        return;
      }
      if (isNotFood(e)) {
        Toast.show({ text: "No food found in this photo. Try another one.", variant: "error" });
        router.replace("/app");
        return;
      }
      if (e instanceof ApiRequestError && e.code === "not_found") {
        Toast.show({ text: e.message, variant: "error" });
        router.replace("/app");
        return;
      }
      if (isAuthRequiredError(e)) {
        openAuthSheet({ reason: "Sign in to analyse meal photos and save your scans." });
        router.replace("/app");
        return;
      }
      if (getPaywallGateReason(e)) {
        Toast.show({ text: e instanceof Error ? e.message : "Free AI scan limit reached.", variant: "error" });
        router.replace({ pathname: "/app/(settings)/pro", params: { reason: "quota" } });
        return;
      }
      logError("Start meal error", e);
      // The photo waits on Today with "Try again"; typing it works right now.
      Toast.show({
        text: "Couldn't read this photo. Try again, or type what you ate.",
        variant: "error",
        action: {
          label: "Type it",
          onPress: () => {
            typeInstead(router);
          },
        },
      });
      router.replace("/app");
    }
  }, [
    createMealFromPhoto,
    createMealFromBarcode,
    initialMealId,
    mealId,
    photoUri,
    barcode,
    router,
    slot,
  ]);

  useEffect(() => {
    void startMealAnalysis();
  }, [startMealAnalysis]);

  const meal = data?.meal;

  // The meal is gone (deleted here or elsewhere), or couldn't be read: leave, once.
  const isGone = mealId !== undefined && (data === null || meal?.status === "deleted");
  const hasFailed = meal?.status === "error";
  const hasLeft = useRef(false);
  useEffect(() => {
    if (hasLeft.current || (!isGone && !hasFailed)) return;
    hasLeft.current = true;
    if (isGone) safeGoBack(router);
    else router.replace("/app");
  }, [isGone, hasFailed, router]);

  const mealItems = data?.mealItems ?? [];

  const isDone =
    !!meal &&
    meal.status === "done" &&
    !!meal.name &&
    !!meal.totalMacros &&
    !!meal.totalNutrients;

  const items = isDone
    ? mealItems.map((item) => ({
        id: item.id,
        name: item.name,
        // The stored calories first: a Quick add of "500 kcal" has no macros,
        // and working it out from them showed "Quick add · 0 cal".
        calories: (item.macrosPer100g.calories || macrosToKcal(item.macrosPer100g)) * (item.grams / 100),
        grams: item.grams,
        review: item.review,
        box: item.box,
        oil: hasOilChoice(item.name) ? oilLevelOf(item) : undefined,
      }))
    : undefined;

  if (photoUri || barcode) {
    return (
      <MealCheck
        photoUri={meal?.photoUri ?? photoUri}
        ready={isDone && items ? { meal, foods: items } : undefined}
        onDone={() => {
          router.dismissTo("/app");
          // Closing keeps the meal too, so both ways out say so and offer Undo.
          if (isDone) showMealLogged(meal.id, meal.mealType ?? currentSlot());
        }}
      />
    );
  }
  if (!isDone || !meal.totalMacros || !items) return <MealCheck onDone={() => { safeGoBack(router); }} />;
  return <MealDetail meal={meal} macros={meal.totalMacros} foods={items} />;
}

// A crash on this screen shows a retry instead of taking the app down.
export { default as ErrorBoundary } from "@/components/errors/ScreenErrorBoundary";
