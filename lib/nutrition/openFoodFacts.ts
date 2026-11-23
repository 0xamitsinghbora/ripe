import Constants from "expo-constants";
import { storage } from "../storage/mmkv";
import type { FdcRawNutrients, Food, MacroNutrients } from "../db/types";

export type OpenFoodFactsProduct = {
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
  rawNutriments: Record<string, unknown>;
  ingredientsText?: string;
  cachedAt: number;
};

const CACHE_PREFIX = "off_product_";
const CACHE_INDEX_KEY = "off_cached_barcodes_index";
const MAX_CACHED_ITEMS = 100;

/**
 * Retrieves a cached Open Food Facts product from local MMKV storage.
 */
export function getCachedOpenFoodFactsProduct(
  barcode: string
): OpenFoodFactsProduct | null {
  try {
    const raw = storage.getString(`${CACHE_PREFIX}${barcode}`);
    if (!raw) return null;
    return JSON.parse(raw) as OpenFoodFactsProduct;
  } catch (error) {
    console.warn("Failed to parse cached OpenFoodFacts product:", error);
    return null;
  }
}

/**
 * Saves an Open Food Facts product to local MMKV storage for instant offline access.
 */
export function cacheOpenFoodFactsProduct(
  product: OpenFoodFactsProduct
): void {
  try {
    storage.set(`${CACHE_PREFIX}${product.barcode}`, JSON.stringify(product));

    // Update index of cached barcodes
    const indexRaw = storage.getString(CACHE_INDEX_KEY);
    let index = indexRaw ? (JSON.parse(indexRaw) as string[]) : [];
    index = [product.barcode, ...index.filter((b) => b !== product.barcode)].slice(
      0,
      MAX_CACHED_ITEMS
    );
    storage.set(CACHE_INDEX_KEY, JSON.stringify(index));
  } catch (error) {
    console.warn("Failed to cache OpenFoodFacts product:", error);
  }
}

/**
 * Returns all locally cached Open Food Facts products (most recently scanned first).
 */
export function getAllCachedBarcodeProducts(): OpenFoodFactsProduct[] {
  try {
    const indexRaw = storage.getString(CACHE_INDEX_KEY);
    if (!indexRaw) return [];
    const barcodes = JSON.parse(indexRaw) as string[];
    const products: OpenFoodFactsProduct[] = [];
    for (const barcode of barcodes) {
      const p = getCachedOpenFoodFactsProduct(barcode);
      if (p) products.push(p);
    }
    return products;
  } catch (error) {
    console.warn("Failed to load cached barcodes index:", error);
    return [];
  }
}

/**
 * Extracts numeric serving grams from Open Food Facts serving fields.
 */
function parseServingGrams(
  servingQuantity?: unknown,
  servingSize?: unknown
): number {
  if (typeof servingQuantity === "number" && servingQuantity > 0) {
    return Math.round(servingQuantity);
  }
  if (typeof servingQuantity === "string") {
    const parsed = parseFloat(servingQuantity);
    if (!isNaN(parsed) && parsed > 0) return Math.round(parsed);
  }
  if (typeof servingSize === "string") {
    // Look for e.g. "30 g", "45g", "250 ml", "1 bar (40g)"
    const match = /([0-9]+(?:\.[0-9]+)?)\s*(?:g|gram|ml)/i.exec(servingSize);
    if (match?.[1]) {
      const parsed = parseFloat(match[1]);
      if (!isNaN(parsed) && parsed > 0) return Math.round(parsed);
    }
  }
  return 100;
}

const OFF_NUTRIENT_MAP: Record<string, keyof FdcRawNutrients> = {
  proteins: "protein",
  fat: "totalLipidFat",
  carbohydrates: "carbohydrateByDifference",
  "energy-kcal": "energy",
  sugars: "sugarsTotal",
  fiber: "fiberTotalDietary",
  sodium: "sodiumNa",
  "saturated-fat": "fattyAcidsTotalSaturated",
  "trans-fat": "fattyAcidsTotalTrans",
  cholesterol: "cholesterol",
  potassium: "potassiumK",
  calcium: "calciumCa",
  iron: "ironFe",
  magnesium: "magnesiumMg",
  zinc: "zincZn",
  "vitamin-a": "vitaminAIu",
  "vitamin-c": "vitaminCTotalAscorbicAcid",
  "vitamin-d": "vitaminDD2D3",
  "vitamin-e": "vitaminEAlphaTocopherol",
  "vitamin-k": "vitaminKPhylloquinone",
  "vitamin-b1": "thiamin",
  "vitamin-b2": "riboflavin",
  "vitamin-pp": "niacin",
  "vitamin-b6": "vitaminB6",
  "vitamin-b9": "folateTotal",
  "vitamin-b12": "vitaminB12",
  alcohol: "alcoholEthyl",
  caffeine: "caffeine",
  "monounsaturated-fat": "fattyAcidsTotalMonounsaturated",
  "polyunsaturated-fat": "fattyAcidsTotalPolyunsaturated",
};

/**
 * Extracts raw micronutrients in internal FdcRawNutrients format.
 */
function extractRawNutrients(
  nutriments: Record<string, unknown>
): FdcRawNutrients {
  const result: Record<string, number> = {};

  for (const [offKey, internalKey] of Object.entries(OFF_NUTRIENT_MAP)) {
    const val100g = nutriments[`${offKey}_100g`];
    if (typeof val100g === "number") {
      result[internalKey] = val100g;
    } else if (typeof val100g === "string") {
      const parsed = parseFloat(val100g);
      if (!isNaN(parsed)) result[internalKey] = parsed;
    }
  }

  return result as FdcRawNutrients;
}

/**
 * Extracts macronutrients per 100g from Open Food Facts nutriments.
 */
function extractMacrosPer100g(
  nutriments: Record<string, unknown>
): MacroNutrients {
  const p = nutriments.proteins_100g ?? nutriments.proteins;
  const f = nutriments.fat_100g ?? nutriments.fat;
  const c = nutriments.carbohydrates_100g ?? nutriments.carbohydrates;

  const protein =
    typeof p === "number" ? p : typeof p === "string" ? parseFloat(p) || 0 : 0;
  const fat =
    typeof f === "number" ? f : typeof f === "string" ? parseFloat(f) || 0 : 0;
  const carbs =
    typeof c === "number" ? c : typeof c === "string" ? parseFloat(c) || 0 : 0;

  return {
    protein: Math.round(protein * 10) / 10,
    fat: Math.round(fat * 10) / 10,
    carbs: Math.round(carbs * 10) / 10,
  };
}

/**
 * Fetches a product by barcode from Open Food Facts REST API v2
 * (`https://world.openfoodfacts.org/api/v2/product/{barcode}.json`),
 * with instant local MMKV caching.
 */
export async function fetchOpenFoodFactsProduct(
  barcode: string,
  locale = "en-US"
): Promise<OpenFoodFactsProduct | null> {
  const cleanBarcode = barcode.trim().replace(/[^0-9]/g, "");
  if (!cleanBarcode) return null;

  // 1. Check local MMKV offline cache first for instant response
  const cached = getCachedOpenFoodFactsProduct(cleanBarcode);
  if (cached) {
    return cached;
  }

  // 2. Fetch from Open Food Facts REST API
  const lang = locale.split("-")[0]?.toLowerCase() || "en";
  const country = locale.split("-")[1]?.toLowerCase() || "us";

  const appName = Constants.expoConfig?.name ?? "Ripe";
  const appVersion = Constants.expoConfig?.version ?? "1.2.1";
  const userAgent = `${appName}/${appVersion} (support@flowhealth.app)`;

  const fields = [
    "code",
    "product_name",
    `product_name_${lang}`,
    "product_name_en",
    "brands",
    "serving_size",
    "serving_quantity",
    "image_url",
    "image_front_url",
    "image_front_small_url",
    "nutriments",
    "ingredients_text",
  ].join(",");

  const endpoints = [
    `https://world.openfoodfacts.org/api/v2/product/${cleanBarcode}.json`,
    `https://world.openfoodfacts.net/api/v2/product/${cleanBarcode}.json`,
  ];

  for (const endpoint of endpoints) {
    try {
      const url = new URL(endpoint);
      url.searchParams.set("cc", country);
      url.searchParams.set("lc", lang);
      url.searchParams.set("fields", fields);

      const controller = new AbortController();
      const timeoutId = setTimeout(() => { controller.abort(); }, 10000);

      const response = await fetch(url.toString(), {
        headers: {
          "User-Agent": userAgent,
          Accept: "application/json",
        },
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) continue;

      const data = (await response.json()) as { status?: number; product?: unknown } | null;
      if (!data || data.status === 0 || !data.product) {
        continue;
      }

      const p = data.product as Record<string, unknown>;
      const nutriments = (p.nutriments ?? {}) as Record<string, unknown>;

      // Resolve localized product name
      const localizedName =
        (typeof p[`product_name_${lang}`] === "string" && (p[`product_name_${lang}`] as string).trim()) ||
        (typeof p.product_name_en === "string" && p.product_name_en.trim()) ||
        (typeof p.product_name === "string" && p.product_name.trim()) ||
        "Packaged Food Item";

      const brand =
        typeof p.brands === "string" && p.brands.trim().length > 0
          ? p.brands.trim()
          : undefined;

      const fullName = brand ? `${brand} - ${localizedName}` : localizedName;

      const servingSize =
        typeof p.serving_size === "string" && p.serving_size.trim().length > 0
          ? p.serving_size.trim()
          : undefined;

      const servingGrams = parseServingGrams(p.serving_quantity, p.serving_size);

      const imageUrl =
        (typeof p.image_front_url === "string" && p.image_front_url) ||
        (typeof p.image_url === "string" && p.image_url) ||
        (typeof p.image_front_small_url === "string" && p.image_front_small_url) ||
        undefined;

      const macrosPer100g = extractMacrosPer100g(nutriments);
      const nutrients = extractRawNutrients(nutriments);

      // Energy calculation
      const energyKcal100g =
        nutriments["energy-kcal_100g"] ?? nutriments["energy-kcal"];
      const caloriesPer100g =
        typeof energyKcal100g === "number"
          ? Math.round(energyKcal100g)
          : Math.round(
              macrosPer100g.protein * 4 +
                macrosPer100g.carbs * 4 +
                macrosPer100g.fat * 9
            );

      const servingFactor = servingGrams / 100;
      const macrosPerServing: MacroNutrients = {
        protein: Math.round(macrosPer100g.protein * servingFactor * 10) / 10,
        fat: Math.round(macrosPer100g.fat * servingFactor * 10) / 10,
        carbs: Math.round(macrosPer100g.carbs * servingFactor * 10) / 10,
      };
      const caloriesPerServing = Math.round(caloriesPer100g * servingFactor);

      const ingredientsText =
        typeof p.ingredients_text === "string" && p.ingredients_text.trim().length > 0
          ? p.ingredients_text.trim()
          : undefined;

      const productResult: OpenFoodFactsProduct = {
        barcode: cleanBarcode,
        name: localizedName,
        brand,
        fullName,
        servingSize,
        servingGrams,
        imageUrl,
        macrosPer100g,
        macrosPerServing,
        nutrients,
        caloriesPer100g,
        caloriesPerServing,
        rawNutriments: nutriments,
        ingredientsText,
        cachedAt: Date.now(),
      };

      // Cache locally in MMKV for instant offline re-access
      cacheOpenFoodFactsProduct(productResult);

      return productResult;
    } catch (error) {
      console.warn(`Error fetching from OpenFoodFacts (${endpoint}):`, error);
    }
  }

  return null;
}

/**
 * Converts an OpenFoodFactsProduct to the internal domain Food model.
 */
export function openFoodFactsProductToFood(
  product: OpenFoodFactsProduct
): Food {
  return {
    identity: { source: "off", id: product.barcode },
    name: { en: product.fullName },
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
