import Meal from "@/components/meal/Meal";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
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
  } = useLocalSearchParams<{
    photoUri?: string;
    mealId?: string;
    source?: "camera" | "library";
    barcode?: string;
  }>();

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
        setMealId(await createMealFromPhoto(photoUri));
      } else if (barcode) {
        setMealId(await createMealFromBarcode(barcode));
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
      Toast.show({ text: "Couldn't analyse this meal. Check your connection and try again.", variant: "error" });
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
  ]);

  useEffect(() => {
    void startMealAnalysis();
  }, [startMealAnalysis]);

  const meal = data?.meal;

  // Redirect if the meal couldn't be found or the analysis errored out.
  useEffect(() => {
    if (meal?.status === "deleted") {
      // Deleted here (More options) or elsewhere: back to Today the way the
      // screen came, the only navigation a delete makes.
      router.dismissTo("/app");
    } else if (meal?.status === "error") {
      router.replace("/app");
    }
  }, [mealId, data, meal?.status, router]);

  if (mealId && data === null) {
    return <Redirect href="/app" />;
  }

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

  const isLoading = !mealId || !data || !isDone;

  return (
    <Meal
      loading={isLoading}
      name={meal?.name}
      mealType={meal?.mealType}
      mealId={meal?.id}
      photoUri={meal?.photoUri ?? photoUri}
      photoId={meal?.photoId}
      totalMacros={meal?.totalMacros}
      totalMicros={meal?.totalMicros}
      mealItems={items}
      alternatives={meal?.alternatives}
      unmatched={meal?.unmatched}
      confidence={meal?.confidence}
      servings={meal?.servings}
    />
  );
}

// A crash on this screen shows a retry instead of taking the app down.
export { default as ErrorBoundary } from "@/components/errors/ScreenErrorBoundary";
