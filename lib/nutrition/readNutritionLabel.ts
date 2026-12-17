import type { MealItemInput } from "@/shared/domain";
import buildMealItemInput from "@/shared/nutrition/buildMealItemInput";
import { nutritionLabelToFood, ocrBoxesToLines, parseNutritionLabel, type NutritionLabel, type OcrBox } from "@/shared/nutritionLabel";
import generateId from "../db/id";

/**
 * Reads a nutrition label photo with the on-device OCR model: no
 * server, no model call. Null when the photo isn't a readable table.
 */
export async function readNutritionLabel(uri: string, ocr: (uri: string) => Promise<OcrBox[]>): Promise<NutritionLabel | null> {
  return parseNutritionLabel(ocrBoxesToLines(await ocr(uri)));
}

/** The label as a meal item: one printed serve, or 100 g when no serve size is printed. */
export function labelToMealItem(label: NutritionLabel, productName = "Packaged food (label)"): MealItemInput {
  const food = nutritionLabelToFood(label, productName, generateId());
  return buildMealItemInput(food, label.servingGrams ?? 100);
}
