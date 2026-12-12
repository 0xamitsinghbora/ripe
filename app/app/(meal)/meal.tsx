import Meal from "@/components/meal/Meal";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";
import { Href, Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useWindowDimensions } from "react-native";
import { Toast } from "@/components/ui/Toast";
import logError from "@/lib/utils/logError";
import processLibraryImage from "@/lib/image/processLibraryImage";
import cropImageToAspect from "@/lib/image/cropImageToAspect";
import { getLocales } from "expo-localization";
import { useMealWithItems } from "@/lib/db/hooks";
import { analyzeMealPhoto, analyzeMealBarcode, isNotFood, NoNutritionError } from "@/lib/meal/analyzeMeal";
import { t } from "@/lib/i18n/engine";
import { isPaymentRequired } from "@/lib/subscription/subscription";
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
      return analyzeMealPhoto(croppedUri);
    },
    [dimensions, fromCamera]
  );

  const createMealFromBarcode = useCallback(async (barcode: string) => {
    const locale = getLocales().at(0)?.languageTag ?? "en-US";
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
      // Out of free photo analyses: the meal and its photo are kept (failed),
      // so it can be retried from Home after upgrading.
      if (isPaymentRequired(e)) {
        router.replace("/app/paywall?source=photo_limit" as Href);
        return;
      }
      if (e instanceof NoNutritionError) {
        Toast.show({ text: t("meal.noNutrition", { name: e.productName }), variant: "error" });
        router.replace("/app");
        return;
      }
      if (isNotFood(e)) {
        Toast.show({ text: t("meal.notFood"), variant: "error" });
        router.replace("/app");
        return;
      }
      logError("Start meal error", e);
      Toast.show({ text: t("meal.analyseError"), variant: "error" });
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
      // screen came, the only navigation a delete makes (ISS-046).
      router.dismissTo("/app");
    } else if ((mealId && data === null) || meal?.status === "error") {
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
        name: item.name.en,
        // The stored calories first: a Quick add of "500 kcal" has no macros,
        // and working it out from them showed "Quick add · 0 cal" (ISS-033).
        calories: (item.macrosPer100g.calories || macrosToKcal(item.macrosPer100g)) * (item.grams / 100),
        grams: item.grams,
        review: item.review,
        box: item.box,
        oil: hasOilChoice(item.name.en) ? oilLevelOf(item) : undefined,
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
