import type { FdcRawNutrients, Food, MacroNutrients } from "./domain";

/** A packaged product resolved from its barcode (Open Food Facts). */
export type BarcodeProduct = {
  barcode: string;
  name: string;
  brand?: string;
  fullName: string;
  servingSize?: string;
  servingGrams: number;
  imageUrl?: string;
  macrosPer100g: MacroNutrients;
  macrosPerServing: MacroNutrients;
  nutrients: FdcRawNutrients;
  caloriesPer100g: number;
  caloriesPerServing: number;
  /** Set when Open Food Facts lists no calories or macros for it: logging it would count 0 kcal. */
  noNutrition?: true;
  ingredientsText?: string;
  /** Epoch millis when the server fetched it from Open Food Facts. */
  cachedAt: number;
};

/** Strips everything except digits; returns "" for an unusable barcode. */
export function cleanBarcode(barcode: string): string {
  return barcode.trim().replace(/[^0-9]/g, "");
}

/** Converts a barcode product to the domain Food model. */
export function barcodeProductToFood(product: BarcodeProduct): Food {
  return {
    identity: { source: "off", id: product.barcode },
    name: product.fullName,
    macroNutrients: product.macrosPer100g,
    nutrients: {
      energy: product.caloriesPer100g,
      protein: product.macrosPer100g.protein,
      totalLipidFat: product.macrosPer100g.fat,
      carbohydrateByDifference: product.macrosPer100g.carbs,
      ...product.nutrients,
    },
  };
}
