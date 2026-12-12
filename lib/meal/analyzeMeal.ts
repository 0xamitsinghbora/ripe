import { barcodeProductToFood } from "@/shared/barcode";
import buildMealItemInput from "@/shared/nutrition/buildMealItemInput";
import * as api from "../api/client";
import { ApiRequestError } from "../api/errors";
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
import { personalContext, rememberRename } from "../food/personal";
import { labelToMealItem } from "../nutrition/readNutritionLabel";
import type { NutritionLabel } from "@/shared/nutritionLabel";

/**
 * Meal logging that needs the server: recognition, parsing and lookups all run
 * there (see docs/adr/0001-backend-server.md). The meal itself is created
 * locally first, so it shows up immediately and survives being offline: a
 * failed analysis leaves it with `status: "error"`, which the UI offers to retry.
 */

const UNIDENTIFIED_MEAL_NAME = "Untitled meal";

/** True when the server found no food in the photo (the meal is removed, nothing was counted). */
/** A packaged product found by its barcode, but listed without nutrition. */
export class NoNutritionError extends Error {
  constructor(readonly productName: string) {
    super(`No nutrition listed for ${productName}`);
    this.name = "NoNutritionError";
  }
}

export function isNotFood(error: unknown): boolean {
  return error instanceof ApiRequestError && error.code === "not_food";
}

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

    const result = await api.analyzePhoto(persistedUri, personalContext());
    replaceMealItems(meal.id, result.items);
    updateMeal(meal.id, {
      status: "done",
      name: result.items.length > 0 ? result.name : UNIDENTIFIED_MEAL_NAME,
      photoId: result.photoId,
      alternatives: result.alternatives,
      unmatched: result.unmatched ?? [],
      confidence: result.confidence,
    });
    analysis.succeeded(result.items.length);
    return meal.id;
  } catch (error) {
    analysis.failed();
    // No food in the photo: nothing to retry, so the meal goes.
    if (isNotFood(error)) {
      updateMeal(meal.id, { status: "deleted" });
      throw error;
    }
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
    const result = await api.analyzePhoto(photoUri, personalContext());
    replaceMealItems(mealId, result.items);
    updateMeal(mealId, {
      status: "done",
      name: result.items.length > 0 ? result.name : UNIDENTIFIED_MEAL_NAME,
      photoId: result.photoId,
      alternatives: result.alternatives,
      unmatched: result.unmatched ?? [],
      confidence: result.confidence,
    });
    analysis.succeeded(result.items.length);
  } catch (error) {
    analysis.failed();
    if (isNotFood(error)) {
      updateMeal(mealId, { status: "deleted" });
      throw error;
    }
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
    // Logging it would count 0 kcal; its printed label is the way in.
    if (product.noNutrition) throw new NoNutritionError(product.name);
    // One serving as printed on the pack (100 g when it gives none).
    const item = buildMealItemInput(barcodeProductToFood(product), product.servingGrams > 0 ? product.servingGrams : 100);
    replaceMealItems(meal.id, [item]);
    updateMeal(meal.id, { status: "done", name: product.name });
    analysis.succeeded(1);
    return meal.id;
  } catch (error) {
    analysis.failed();
    // Nothing to retry when the product has no nutrition: no failed meal on Today.
    if (error instanceof NoNutritionError) {
      updateMeal(meal.id, { status: "deleted" });
      throw error;
    }
    logError("analyzeMealBarcode error", error);
    updateMeal(meal.id, { status: "error" });
    throw error;
  }
}

/** Logs a packaged food from its printed nutrition table (ISS-039), read on the device. */
export function logNutritionLabel(label: NutritionLabel): string {
  const analysis = startAnalysis("label");
  const item = labelToMealItem(label);
  const meal = createMeal({ status: "processing" });
  replaceMealItems(meal.id, [item]);
  updateMeal(meal.id, { status: "done", name: item.name.en });
  analysis.succeeded(1);
  return meal.id;
}

export async function correctMeal(mealId: string, correction: string): Promise<void> {
  const existing = getMealWithItems(mealId);
  if (!existing) return;

  updateMeal(mealId, { status: "processing" });
  try {
    const previousItems = existing.mealItems.map((item) => ({ name: item.name.en, grams: item.grams }));
    // The photo goes along, so a correction the rules can't read is checked against it.
    const result = await api.analyzeCorrection(previousItems, correction, existing.meal.photoId);
    if (result.items.length === 0) {
      updateMeal(mealId, { status: "done" });
      return;
    }

    replaceMealItems(mealId, result.items);
    const name =
      existing.meal.name && existing.meal.name !== UNIDENTIFIED_MEAL_NAME ? existing.meal.name : result.name;
    // The user has checked it now: no "not sure" prompt any more.
    updateMeal(mealId, { status: "done", name, unmatched: result.unmatched ?? [], confidence: undefined });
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
    const result = await api.analyzeLabel(label, personalContext());
    replaceMealItems(mealId, result.items);
    updateMeal(mealId, {
      status: "done",
      name: result.name,
      unmatched: result.unmatched ?? [],
      confidence: undefined,
      alternatives: previousAlternatives
        .filter((alternative) => alternative.label !== label)
        .concat(previousName ? [{ label: previousName.toLowerCase(), score: 0 }] : []),
    });
    // Next time this dish is recognized, it's logged as the user's pick (ISS-042).
    if (previousName && previousName !== UNIDENTIFIED_MEAL_NAME) rememberRename(previousName, label);
    track("meal_corrected", { kind: "alternative" });
  } catch (error) {
    logError("reidentifyMeal error", error);
    updateMeal(mealId, { status: "done" });
    throw error;
  }
}
