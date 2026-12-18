import { barcodeProductToFood } from "@/shared/barcode";
import buildMealItemInput from "@/shared/nutrition/buildMealItemInput";
import * as api from "../api/client";
import { ApiRequestError } from "../api/errors";
import {
  createMeal,
  getMealWithItems,
  logCompletedMeal,
  replaceMealItems,
  updateMeal,
} from "../db/repositories/mealRepository";
import { compressMealPhoto } from "../image/compressMealPhoto";
import persistMealImage, { deleteLocalMealImage } from "../image/persistMealImage";
import { lookupBarcodeWithCache } from "../nutrition/barcodeCache";
import { storage } from "../storage/mmkv";
import logError from "../utils/logError";
import { personalContext, rememberRename } from "../food/personal";
import { labelToMealItem } from "../nutrition/readNutritionLabel";
import { recordLocalAiScan, refreshEntitlementFromServer } from "../pricing/entitlementStore";
import type { NutritionLabel } from "@/shared/nutritionLabel";
import { trackEvent } from "../analytics";
import { recordMealLoggedEvent } from "./trackMeal";
import { correctionDiff, type CorrectionDiff } from "./correctionDiff";
import { tryOnDevicePhotoAnalysis } from "./onDevicePhotoGate";

/**
 * Meal logging that needs the server: recognition, parsing and lookups all run
 * there. The meal itself is created
 * locally first, so it shows up immediately and survives being offline: a
 * failed analysis leaves it with `status: "error"`, which the UI offers to retry.
 */

const UNIDENTIFIED_MEAL_NAME = "Untitled meal";

/** A packaged product found by its barcode, but listed without nutrition. */
export class NoNutritionError extends Error {
  constructor(readonly productName: string) {
    super(`No nutrition listed for ${productName}`);
    this.name = "NoNutritionError";
  }
}

/** True when the server found no food in the photo (the meal is removed, nothing was counted). */
export function isNotFood(error: unknown): boolean {
  return error instanceof ApiRequestError && error.code === "not_food";
}

function isUnrecoverablePhotoError(error: unknown): boolean {
  return isNotFood(error) || (error instanceof ApiRequestError && error.code === "not_found");
}

async function runPhotoAnalysis(
  mealId: string,
  photoUri: string,
  tag: string,
  locale?: string,
  bytes?: number
): Promise<void> {
  try {
    const result = await api.analyzePhoto(photoUri, personalContext(), locale, bytes);
    recordLocalAiScan();
    void refreshEntitlementFromServer().catch(() => undefined);
    replaceMealItems(mealId, result.items);
    updateMeal(mealId, {
      status: "done",
      name: result.items.length > 0 ? result.name : UNIDENTIFIED_MEAL_NAME,
      photoId: result.photoId,
      alternatives: result.alternatives,
      unmatched: result.unmatched ?? [],
      confidence: result.confidence,
    });
    recordMealLoggedEvent(mealId, "photo");
  } catch (error) {
    // No food or unresolvable barcode in the photo: nothing to retry, so the meal goes.
    if (isUnrecoverablePhotoError(error)) {
      deleteLocalMealImage(photoUri);
      updateMeal(mealId, { status: "deleted", photoUri: undefined });
      throw error;
    }
    logError(`${tag} error`, error);
    updateMeal(mealId, { status: "error" });
    throw error;
  }
}

/** Creates a meal from a photo, trying free on-device barcode + label OCR detection first. */
export async function analyzeMealPhoto(photoUri: string, locale?: string): Promise<string> {
  const meal = createMeal({ status: "processing" });
  try {
    const resolvedLocale = locale ?? "en-IN";
    const onDevice = await tryOnDevicePhotoAnalysis(photoUri, resolvedLocale);
    if (onDevice) {
      replaceMealItems(meal.id, onDevice.items);
      updateMeal(meal.id, { status: "done", name: onDevice.name });
      recordMealLoggedEvent(meal.id, "photo_on_device");
      return meal.id;
    }

    const compressed = await compressMealPhoto(photoUri);
    const persistedUri = await persistMealImage(compressed.uri, meal.id);
    updateMeal(meal.id, { photoUri: persistedUri });
    await runPhotoAnalysis(meal.id, persistedUri, "analyzeMealPhoto", locale, compressed.bytes);
    return meal.id;
  } catch (error) {
    if (!isUnrecoverablePhotoError(error)) {
      logError("analyzeMealPhoto error", error);
      updateMeal(meal.id, { status: "error" });
    }
    throw error;
  }
}

/** Retries a photo meal whose analysis failed (for example, it was taken offline). */
export async function retryMealPhoto(mealId: string): Promise<void> {
  const existing = getMealWithItems(mealId);
  const photoUri = existing?.meal.photoUri;
  if (!photoUri) return;

  updateMeal(mealId, { status: "processing" });
  await runPhotoAnalysis(mealId, photoUri, "retryMealPhoto");
}

export async function analyzeMealBarcode(barcode: string, locale: string): Promise<string> {
  const meal = createMeal({ status: "processing" });
  try {
    const product = await lookupBarcodeWithCache(storage, api.lookupBarcode, barcode, locale);
    // Logging it would count 0 kcal; its printed label is the way in.
    if (product.noNutrition) throw new NoNutritionError(product.name);
    // One serving as printed on the pack (100 g when it gives none).
    const item = buildMealItemInput(barcodeProductToFood(product), product.servingGrams > 0 ? product.servingGrams : 100);
    replaceMealItems(meal.id, [item]);
    updateMeal(meal.id, { status: "done", name: product.name });
    recordMealLoggedEvent(meal.id, "barcode");
    return meal.id;
  } catch (error) {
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

/** Logs a packaged food from its printed nutrition table, read on the device. */
export function logNutritionLabel(label: NutritionLabel): string {
  const item = labelToMealItem(label);
  const mealId = logCompletedMeal({ name: item.name, items: [item] });
  recordMealLoggedEvent(mealId, "label");
  return mealId;
}

export async function correctMeal(mealId: string, correction: string): Promise<void> {
  const existing = getMealWithItems(mealId);
  if (!existing) return;

  updateMeal(mealId, { status: "processing" });
  try {
    const previousItems = existing.mealItems.map((item) => ({ name: item.name, grams: item.grams }));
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
    trackEvent("meal_corrected", {
      method: "ai",
      has_photo: Boolean(existing.meal.photoId),
    });
  } catch (error) {
    logError("correctMeal error", error);
    updateMeal(mealId, { status: "done" });
    throw error;
  }
}

export type CorrectionPreview = {
  result: Awaited<ReturnType<typeof api.analyzeCorrection>>;
  diff: CorrectionDiff;
};

/**
 * Works out what a correction would change, without saving anything, so the
 * fix screen can show before and after first. Null when the meal is gone or
 * the correction matched no food. Save what the user saw with `applyCorrection`.
 */
export async function previewCorrection(mealId: string, correction: string): Promise<CorrectionPreview | null> {
  const existing = getMealWithItems(mealId);
  if (!existing) return null;
  const previousItems = existing.mealItems.map((item) => ({ name: item.name, grams: item.grams }));
  const result = await api.analyzeCorrection(previousItems, correction, existing.meal.photoId);
  if (result.items.length === 0) return null;
  return { result, diff: correctionDiff(existing.mealItems, result.items) };
}

/** Saves a correction the user accepted in the preview. */
export function applyCorrection(mealId: string, preview: CorrectionPreview): void {
  const existing = getMealWithItems(mealId);
  if (!existing) return;
  const { result } = preview;
  replaceMealItems(mealId, result.items);
  const name =
    existing.meal.name && existing.meal.name !== UNIDENTIFIED_MEAL_NAME ? existing.meal.name : result.name;
  updateMeal(mealId, { status: "done", name, unmatched: result.unmatched ?? [], confidence: undefined });
  trackEvent("meal_corrected", { method: "ai", has_photo: Boolean(existing.meal.photoId) });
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
    // Next time this dish is recognized, it's logged as the user's pick.
    if (previousName && previousName !== UNIDENTIFIED_MEAL_NAME) rememberRename(previousName, label);
    trackEvent("meal_reidentified", { selected_label: label });
  } catch (error) {
    logError("reidentifyMeal error", error);
    updateMeal(mealId, { status: "done" });
    throw error;
  }
}
