import { barcodeProductToFood } from "@/shared/barcode";
import buildMealItemInput from "@/shared/nutrition/buildMealItemInput";
import * as api from "../api/client";
import {
  createMeal,
  getMealWithItems,
  replaceMealItems,
  updateMeal,
} from "../db/repositories/mealRepository";
import persistMealImage from "../image/persistMealImage";
import { lookupBarcodeProduct } from "../nutrition/barcodes";
import logError from "../utils/logError";
import { track, type MealMethod } from "../analytics/events";

/**
 * Meal logging that needs the server: recognition, parsing and lookups all run
 * there (see docs/adr/0001-backend-server.md). The meal itself is created
 * locally first, so it shows up immediately and survives being offline: a
 * failed analysis leaves it with `status: "error"`, which the UI offers to retry.
 */

const UNIDENTIFIED_MEAL_NAME = "Untitled meal";

/** Times one analysis and reports how it went. */
function startAnalysis(method: MealMethod) {
  const startedAt = Date.now();
  track("meal_analysis_started", { method });
  return {
    succeeded: (itemCount: number) => {
      track("meal_analysis_succeeded", { method, item_count: itemCount, duration_ms: Date.now() - startedAt });
    },
    failed: () => {
      track("meal_analysis_failed", { method, duration_ms: Date.now() - startedAt });
    },
  };
}

/** Creates a meal from a photo. */
export async function analyzeMealPhoto(photoUri: string): Promise<string> {
  const meal = createMeal({ status: "processing" });
  const analysis = startAnalysis("photo");
  try {
    const persistedUri = await persistMealImage(photoUri, meal.id);
    updateMeal(meal.id, { photoUri: persistedUri });

    const result = await api.analyzePhoto(persistedUri);
    replaceMealItems(meal.id, result.items);
    updateMeal(meal.id, {
      status: "done",
      name: result.items.length > 0 ? result.name : UNIDENTIFIED_MEAL_NAME,
      photoId: result.photoId,
      alternatives: result.alternatives,
      unmatched: result.unmatched ?? [],
    });
    analysis.succeeded(result.items.length);
    return meal.id;
  } catch (error) {
    analysis.failed();
    logError("analyzeMealPhoto error", error);
    updateMeal(meal.id, { status: "error" });
    throw error;
  }
}

/** Retries a photo meal whose analysis failed (for example, it was taken offline). */
export async function retryMealPhoto(mealId: string): Promise<void> {
  const existing = getMealWithItems(mealId);
  const photoUri = existing?.meal.photoUri;
  if (!photoUri) return;

  updateMeal(mealId, { status: "processing" });
  const analysis = startAnalysis("photo");
  try {
    const result = await api.analyzePhoto(photoUri);
    replaceMealItems(mealId, result.items);
    updateMeal(mealId, {
      status: "done",
      name: result.items.length > 0 ? result.name : UNIDENTIFIED_MEAL_NAME,
      photoId: result.photoId,
      alternatives: result.alternatives,
      unmatched: result.unmatched ?? [],
    });
    analysis.succeeded(result.items.length);
  } catch (error) {
    analysis.failed();
    logError("retryMealPhoto error", error);
    updateMeal(mealId, { status: "error" });
    throw error;
  }
}

export async function analyzeMealBarcode(barcode: string, locale: string): Promise<string> {
  const meal = createMeal({ status: "processing" });
  const analysis = startAnalysis("barcode");
  try {
    const product = await lookupBarcodeProduct(barcode, locale);
    const item = buildMealItemInput(barcodeProductToFood(product), 100);
    replaceMealItems(meal.id, [item]);
    updateMeal(meal.id, { status: "done", name: product.name });
    analysis.succeeded(1);
    return meal.id;
  } catch (error) {
    analysis.failed();
    logError("analyzeMealBarcode error", error);
    updateMeal(meal.id, { status: "error" });
    throw error;
  }
}

export async function correctMeal(mealId: string, correction: string): Promise<void> {
  const existing = getMealWithItems(mealId);
  if (!existing) return;

  updateMeal(mealId, { status: "processing" });
  try {
    const previousItems = existing.mealItems.map((item) => ({ name: item.name.en, grams: item.grams }));
    const result = await api.analyzeCorrection(previousItems, correction);
    if (result.items.length === 0) {
      updateMeal(mealId, { status: "done" });
      return;
    }

    replaceMealItems(mealId, result.items);
    const name =
      existing.meal.name && existing.meal.name !== UNIDENTIFIED_MEAL_NAME ? existing.meal.name : result.name;
    updateMeal(mealId, { status: "done", name, unmatched: result.unmatched ?? [] });
    track("meal_corrected", { kind: "text" });
  } catch (error) {
    logError("correctMeal error", error);
    updateMeal(mealId, { status: "done" });
    throw error;
  }
}

/** Swaps a recognized meal for one of its alternatives. */
export async function reidentifyMeal(mealId: string, label: string): Promise<void> {
  const existing = getMealWithItems(mealId);
  if (!existing) return;

  const previousName = existing.meal.name;
  const previousAlternatives = existing.meal.alternatives ?? [];

  updateMeal(mealId, { status: "processing" });
  try {
    const result = await api.analyzeLabel(label);
    replaceMealItems(mealId, result.items);
    updateMeal(mealId, {
      status: "done",
      name: result.name,
      unmatched: result.unmatched ?? [],
      alternatives: previousAlternatives
        .filter((alternative) => alternative.label !== label)
        .concat(previousName ? [{ label: previousName.toLowerCase(), score: 0 }] : []),
    });
    track("meal_corrected", { kind: "alternative" });
  } catch (error) {
    logError("reidentifyMeal error", error);
    updateMeal(mealId, { status: "done" });
    throw error;
  }
}
