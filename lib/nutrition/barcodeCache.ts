import type { BarcodeProduct } from "@/shared/barcode";
import type { NutritionLabel } from "@/shared/nutritionLabel";

/**
 * Pure local barcode cache helpers, isolated from MMKV so unit tests can run
 * in Node without React Native native bindings.
 */
export type BarcodeStore = {
  getString: (key: string) => string | undefined;
  set: (key: string, value: string) => void;
};

export const BARCODE_CACHE_PREFIX = "off_product_";

/** Strips non-digits from a scanned barcode. */
export function cleanBarcode(barcode: string): string {
  return barcode.trim().replace(/[^0-9]/g, "");
}

export function readCachedBarcode(store: BarcodeStore, barcode: string): BarcodeProduct | null {
  if (!barcode) return null;
  const raw = store.getString(`${BARCODE_CACHE_PREFIX}${barcode}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as BarcodeProduct;
  } catch {
    return null;
  }
}

export function rememberBarcodeProduct(store: BarcodeStore, product: BarcodeProduct): void {
  store.set(`${BARCODE_CACHE_PREFIX}${product.barcode}`, JSON.stringify(product));
}

/** A pack no list knows, from the label the user photographed: kept so its barcode is found next time. */
export function productFromLabel(barcode: string, name: string, label: NutritionLabel, now: number): BarcodeProduct {
  const { kcal, protein, carbs, fat, sugar, fiber, saturatedFat, transFat, sodiumMg } = label.per100g;
  const servingGrams = label.servingGrams ?? 100;
  const share = servingGrams / 100;
  return {
    barcode: cleanBarcode(barcode),
    name,
    fullName: name,
    servingSize: `${servingGrams} ${label.liquid ? "ml" : "g"}`,
    servingGrams,
    macrosPer100g: { protein, carbs, fat },
    macrosPerServing: { protein: protein * share, carbs: carbs * share, fat: fat * share },
    nutrients: {
      ...(sugar === undefined ? {} : { sugarsTotal: sugar }),
      ...(fiber === undefined ? {} : { fiberTotalDietary: fiber }),
      ...(saturatedFat === undefined ? {} : { fattyAcidsTotalSaturated: saturatedFat }),
      ...(transFat === undefined ? {} : { fattyAcidsTotalTrans: transFat }),
      ...(sodiumMg === undefined ? {} : { sodiumNa: sodiumMg / 1000 }),
    },
    caloriesPer100g: kcal,
    caloriesPerServing: kcal * share,
    cachedAt: now,
  };
}

export async function lookupBarcodeWithCache(
  store: BarcodeStore,
  fetchProduct: (code: string, locale: string) => Promise<BarcodeProduct>,
  barcode: string,
  locale = "en-US"
): Promise<BarcodeProduct> {
  const clean = cleanBarcode(barcode);
  const local = readCachedBarcode(store, clean);
  if (local) return local;
  const product = await fetchProduct(clean, locale);
  if (product.barcode) rememberBarcodeProduct(store, product);
  return product;
}
