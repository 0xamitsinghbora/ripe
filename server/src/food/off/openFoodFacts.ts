import type { FdcRawNutrients, MacroNutrients } from "../../../../shared/domain";
import { round1 } from "../../../../shared/math";
import macrosToKcal from "../../../../shared/nutrition/macrosToKcal";
import type { BarcodeProduct } from "../../../../shared/barcode";

function parseNum(value: unknown): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = parseFloat(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

/**
 * Extracts numeric serving grams from Open Food Facts serving fields.
 */
function parseServingGrams(
  servingQuantity?: unknown,
  servingSize?: unknown
): number {
  const qty = parseNum(servingQuantity);
  if (qty !== undefined && qty > 0) return Math.round(qty);
  if (typeof servingSize === "string") {
    // Look for e.g. "30 g", "45g", "250 ml", "1 bar (40g)"
    const match = /([0-9]+(?:\.[0-9]+)?)\s*(?:g|gram|ml)/i.exec(servingSize);
    const parsed = match?.[1] ? parseFloat(match[1]) : NaN;
    if (!isNaN(parsed) && parsed > 0) return Math.round(parsed);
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
  // Rarely on labels; kept when they are.
  chromium: "chromiumCr",
  molybdenum: "molybdenumMo",
  chloride: "chlorideCl",
  fluoride: "fluorideF",
  // Open Food Facts' *_100g values are in grams: vitamin A as retinol
  // activity (RAE), not IU.
  "vitamin-a": "vitaminARae",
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
export function extractRawNutrients(
  nutriments: Record<string, unknown>
): FdcRawNutrients {
  const result: Record<string, number> = {};

  for (const [offKey, internalKey] of Object.entries(OFF_NUTRIENT_MAP)) {
    const parsed = parseNum(nutriments[`${offKey}_100g`]);
    if (parsed !== undefined) result[internalKey] = parsed;
  }

  // The app reads vitamin D in IU only (getFoodNutrients): 1 µg = 40 IU.
  if ("vitaminDD2D3" in result) {
    result.vitaminDD2D3InternationalUnits = result.vitaminDD2D3 * 1e6 * VITAMIN_D_IU_PER_UG;
  }

  return result;
}

const VITAMIN_D_IU_PER_UG = 40;

/**
 * Extracts macronutrients per 100g from Open Food Facts nutriments.
 */
function extractMacrosPer100g(
  nutriments: Record<string, unknown>
): MacroNutrients {
  return {
    protein: round1(parseNum(nutriments.proteins_100g ?? nutriments.proteins) ?? 0),
    fat: round1(parseNum(nutriments.fat_100g ?? nutriments.fat) ?? 0),
    carbs: round1(parseNum(nutriments.carbohydrates_100g ?? nutriments.carbohydrates) ?? 0),
  };
}

/** Strips everything but digits; returns "" for an unusable barcode. */
export function cleanBarcode(barcode: string): string {
  return barcode.trim().replace(/[^0-9]/g, "");
}

/**
 * Fetches a product by barcode from the Open Food Facts REST API v2
 * (`https://world.openfoodfacts.org/api/v2/product/{barcode}.json`).
 *
 * Caching is the caller's job (see services/barcodes.ts), so every device
 * shares one cache instead of each phone hitting Open Food Facts.
 */
export async function fetchOpenFoodFactsProduct(
  barcode: string,
  locale = "en-US"
): Promise<BarcodeProduct | null> {
  const clean = cleanBarcode(barcode);
  if (!clean) return null;

  const lang = "en";
  const country = locale.split("-")[1]?.toLowerCase() || "us";

  // Open Food Facts asks API clients to identify themselves.
  const userAgent = "Ripe-Server/0.1";

  const fields = [
    "code",
    "product_name",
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
    `https://world.openfoodfacts.org/api/v2/product/${clean}.json`,
    `https://world.openfoodfacts.net/api/v2/product/${clean}.json`,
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

      const localizedName =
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
          : Math.round(macrosToKcal(macrosPer100g));

      const hasNutrition =
        parseNum(energyKcal100g) !== undefined ||
        ["proteins", "fat", "carbohydrates"].some((k) => parseNum(nutriments[`${k}_100g`] ?? nutriments[k]) !== undefined);

      const servingFactor = servingGrams / 100;
      const macrosPerServing: MacroNutrients = {
        protein: round1(macrosPer100g.protein * servingFactor),
        fat: round1(macrosPer100g.fat * servingFactor),
        carbs: round1(macrosPer100g.carbs * servingFactor),
      };
      const caloriesPerServing = Math.round(caloriesPer100g * servingFactor);

      const ingredientsText =
        typeof p.ingredients_text === "string" && p.ingredients_text.trim().length > 0
          ? p.ingredients_text.trim()
          : undefined;

      const productResult: BarcodeProduct = {
        barcode: clean,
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
        ...(hasNutrition ? {} : { noNutrition: true as const }),
        ingredientsText,
        cachedAt: Date.now(),
      };

      return productResult;
    } catch (error) {
      console.warn(`Error fetching from OpenFoodFacts (${endpoint}):`, error);
    }
  }

  return null;
}
