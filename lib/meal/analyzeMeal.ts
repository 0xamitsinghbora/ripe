import {
  createMeal,
  updateMeal,
  replaceMealItems,
  getMealWithItems,
} from "../db/repositories/mealRepository";
import persistMealImage from "../image/persistMealImage";
import {
  detectedItemsToMealItems,
  resolveEntryToMealItems,
  offProductToFood,
  buildMealItemInput,
} from "./pipeline";
import parseDescription from "./parseDescription";
import applyCorrection from "./applyCorrection";
import identifyFood from "../vision/identifyFood";
import { FOOD_CATALOG } from "../vision/foodCatalog";
import { identifyFoodFromServer } from "../server/api";
import { serverConfig } from "../server/config";
import type { Food, MealAlternative } from "../db/types";
import { fetchProduct } from "../off/fetchProduct";
import offExtractMacros from "../off/offExtractMacros";
import offExtractNutrients from "../off/offExtractNutrients";
import logError from "../utils/logError";

const UNIDENTIFIED_MEAL_NAME = "Untitled meal";

function titleCase(text: string): string {
  return text
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * Creates a meal from a photo.
 *
 * Strategy: try server (Gemma multimodal) first for best accuracy. If offline
 * or server fails, fall back to on-device CLIP recognition.
 */
export async function analyzeMealPhoto(photoUri: string): Promise<string> {
  const meal = createMeal({ status: "processing" });
  try {
    const persistedUri = await persistMealImage(photoUri, meal.id);
    updateMeal(meal.id, { photoUri: persistedUri });

    if (serverConfig.preferServerOverLocal) {
      const serverResult = await identifyFoodFromServer(persistedUri);
      if (serverResult) {
        const food: Food = {
          identity: { source: "manual", id: serverResult.name },
          name: { en: serverResult.name },
          macroNutrients: serverResult.macroNutrientsPer100g,
          nutrients: {
            energy:
              serverResult.macroNutrientsPer100g.protein * 4 +
              serverResult.macroNutrientsPer100g.carbs * 4 +
              serverResult.macroNutrientsPer100g.fat * 9,
            protein: serverResult.macroNutrientsPer100g.protein,
            totalLipidFat: serverResult.macroNutrientsPer100g.fat,
            carbohydrateByDifference: serverResult.macroNutrientsPer100g.carbs,
          },
        };
        const item = buildMealItemInput(food, 100);
        replaceMealItems(meal.id, [item]);
        updateMeal(meal.id, { status: "done", name: titleCase(serverResult.name) });
        return meal.id;
      }
    }

    // Fallback: on-device CLIP recognition
    const { matches } = await identifyFood(persistedUri);
    const best = matches.at(0);

    if (!best) {
      replaceMealItems(meal.id, []);
      updateMeal(meal.id, { status: "done", name: UNIDENTIFIED_MEAL_NAME });
      return meal.id;
    }

    const alternatives: MealAlternative[] = matches
      .slice(1)
      .map((match) => ({ label: match.entry.label, score: match.score }));

    const items = await resolveEntryToMealItems(best.entry);

    replaceMealItems(meal.id, items);
    updateMeal(meal.id, {
      status: "done",
      name: titleCase(best.entry.label),
      alternatives,
    });
    return meal.id;
  } catch (error) {
    logError("analyzeMealPhoto error", error);
    updateMeal(meal.id, { status: "error" });
    throw error;
  }
}

export async function analyzeMealBarcode(
  barcode: string,
  locale: string
): Promise<string> {
  const meal = createMeal({ status: "processing" });
  try {
    const product = await fetchProduct(barcode, locale);
    if (!product) {
      updateMeal(meal.id, { status: "error" });
      return meal.id;
    }

    const nutriments = product.nutriments as Record<string, unknown>;
    const macroNutrients = offExtractMacros(nutriments);
    const nutrients = offExtractNutrients(nutriments);
    const food = offProductToFood(barcode, product, macroNutrients, nutrients);

    const item = buildMealItemInput(food, 100);
    replaceMealItems(meal.id, [item]);
    updateMeal(meal.id, { status: "done", name: product.name });
    return meal.id;
  } catch (error) {
    logError("analyzeMealBarcode error", error);
    updateMeal(meal.id, { status: "error" });
    throw error;
  }
}

export async function correctMeal(
  mealId: string,
  correction: string
): Promise<void> {
  const existing = getMealWithItems(mealId);
  if (!existing) return;

  updateMeal(mealId, { status: "processing" });
  try {
    const previousItems = existing.mealItems.map((item) => ({
      name: item.name.en,
      grams: item.grams,
    }));

    const corrected = applyCorrection(previousItems, correction);
    if (corrected.length === 0) {
      updateMeal(mealId, { status: "done" });
      return;
    }

    const items = await detectedItemsToMealItems(corrected);
    replaceMealItems(mealId, items);

    const name =
      existing.meal.name && existing.meal.name !== UNIDENTIFIED_MEAL_NAME
        ? existing.meal.name
        : parseDescription(corrected.map((item) => item.name).join(", "))
            .mealName;

    updateMeal(mealId, { status: "done", name });
  } catch (error) {
    logError("correctMeal error", error);
    updateMeal(mealId, { status: "error" });
    throw error;
  }
}

export async function reidentifyMeal(
  mealId: string,
  label: string
): Promise<void> {
  const existing = getMealWithItems(mealId);
  if (!existing) return;

  const entry = FOOD_CATALOG.find((candidate) => candidate.label === label);
  if (!entry) {
    logError("reidentifyMeal: unknown catalog label", label);
    return;
  }

  const previousName = existing.meal.name;
  const previousAlternatives = existing.meal.alternatives ?? [];

  updateMeal(mealId, { status: "processing" });
  try {
    const items = await resolveEntryToMealItems(entry);
    replaceMealItems(mealId, items);

    const alternatives: MealAlternative[] = previousAlternatives
      .filter((alternative) => alternative.label !== label)
      .concat(
        previousName
          ? [{ label: previousName.toLowerCase(), score: 0 }]
          : []
      );

    updateMeal(mealId, {
      status: "done",
      name: titleCase(entry.label),
      alternatives,
    });
  } catch (error) {
    logError("reidentifyMeal error", error);
    updateMeal(mealId, { status: "error" });
    throw error;
  }
}
