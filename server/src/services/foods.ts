import type { MealAnalysis } from "../../../shared/api";
import type { BarcodeProduct } from "../../../shared/barcode";
import type { Food, MealAlternative, MealItemInput } from "../../../shared/domain";
import buildMealItemInput from "../../../shared/nutrition/buildMealItemInput";
import type { Ai, ModelImage } from "../ai/model";
import { foodEstimatePrompt, PHOTO_PROMPT } from "../ai/prompts";
import { FOOD_CATALOG, type CatalogEntry } from "../food/catalog/foodCatalog";
import type { FoodStore } from "../food/fdc/foodStore";
import { pinnedFdcId } from "../food/fdc/queryPins";
import applyCorrection from "../food/meal/applyCorrection";
import expandEntry, { entryGrams } from "../food/meal/expandEntry";
import parseDescription, { type DetectedItem } from "../food/meal/parseDescription";
import { rankAcceptableCandidates } from "../food/meal/rankCandidates";
import { cleanBarcode, fetchOpenFoodFactsProduct } from "../food/off/openFoodFacts";
import { ApiError } from "../http";
import type { LookupCache } from "./cache";

const DAY_MS = 24 * 60 * 60 * 1000;
const ESTIMATE_TTL_MS = 180 * DAY_MS;
const BARCODE_TTL_MS = 30 * DAY_MS;
const PHOTO_TIMEOUT_MS = 120_000;
const MAX_ALTERNATIVES = 4;
const UNIDENTIFIED_MEAL_NAME = "Untitled meal";

export type FoodService = ReturnType<typeof createFoodService>;

/**
 * Everything that turns "what was eaten" into nutrient-complete meal items:
 * FDC lookups, model estimates, photo recognition, text parsing, corrections,
 * and barcodes.
 */
export function createFoodService(deps: { store: FoodStore; ai: Ai; cache: LookupCache }) {
  const { store, ai, cache } = deps;

  const catalogByLabel = new Map<string, CatalogEntry>(
    FOOD_CATALOG.map((entry) => [normalize(entry.label), entry])
  );

  /** FDC first (pinned row, then ranked search); a cached model estimate last. */
  async function resolveFood(query: string): Promise<Food | null> {
    const key = normalize(query);
    if (!key) return null;

    const pinned = pinnedFdcId(key);
    if (pinned !== undefined) {
      const food = store.getFood(pinned);
      if (food) return food;
    }

    for (const candidate of rankAcceptableCandidates(key, store.searchCandidates(key))) {
      const food = store.getFood(candidate.fdcId);
      if (food) return food;
    }

    return estimateFood(key);
  }

  async function estimateFood(query: string): Promise<Food | null> {
    const cacheKey = `estimate:${query}`;
    const cached = await cache.get<Food>(cacheKey, ESTIMATE_TTL_MS);
    if (cached) return cached;

    let reply: unknown;
    try {
      reply = await ai.json(foodEstimatePrompt(query));
    } catch {
      return null;
    }
    const parsed = reply as Record<string, unknown>;
    const protein = num(parsed.protein_per_100g);
    const fat = num(parsed.fat_per_100g);
    const carbs = num(parsed.carbs_per_100g);
    if (protein + fat + carbs <= 0) return null;

    const food: Food = {
      identity: { source: "manual", id: `estimate:${query}` },
      name: { en: typeof parsed.name === "string" && parsed.name ? parsed.name : query },
      macroNutrients: { protein, fat, carbs },
      nutrients: {
        energy: protein * 4 + carbs * 4 + fat * 9,
        protein,
        totalLipidFat: fat,
        carbohydrateByDifference: carbs,
      },
    };
    await cache.set(cacheKey, food);
    return food;
  }

  async function toMealItems(detected: DetectedItem[]): Promise<MealItemInput[]> {
    const resolved = await Promise.all(
      detected.map(async (item) => {
        const food = await resolveFood(item.name);
        return food ? buildMealItemInput(food, item.grams) : null;
      })
    );
    return resolved.filter((item): item is MealItemInput => item !== null);
  }

  /** A recognized name: a catalog dish expands into its ingredients. */
  function detectedForName(name: string, grams?: number): DetectedItem[] {
    const entry = catalogByLabel.get(normalize(name));
    if (entry) return expandEntry(entry, grams ?? entryGrams(entry));
    if (grams && grams > 0) return [{ name, grams: Math.round(grams) }];
    return parseDescription(name).items;
  }

  return {
    resolveFood,

    async analyzeText(description: string): Promise<MealAnalysis> {
      const { mealName, items } = parseDescription(description);
      return { name: mealName || "Meal", items: await toMealItems(items), alternatives: [] };
    },

    async analyzeCorrection(
      previous: DetectedItem[],
      correction: string
    ): Promise<MealAnalysis> {
      const corrected = applyCorrection(previous, correction);
      return {
        name: parseDescription(corrected.map((item) => item.name).join(", ")).mealName,
        items: await toMealItems(corrected),
        alternatives: [],
      };
    },

    async analyzeLabel(label: string): Promise<MealAnalysis> {
      return {
        name: titleCase(label),
        items: await toMealItems(detectedForName(label)),
        alternatives: [],
      };
    },

    async analyzePhoto(image: ModelImage): Promise<MealAnalysis> {
      const reply = (await ai.json(PHOTO_PROMPT, {
        images: [image],
        timeoutMs: PHOTO_TIMEOUT_MS,
      })) as Record<string, unknown>;

      const name = typeof reply.name === "string" ? reply.name.trim() : "";
      const rawItems = Array.isArray(reply.items) ? reply.items : [];
      const confidence = Math.min(1, Math.max(0, num(reply.confidence) || 0.5));

      const detected = rawItems.flatMap((raw) => {
        const item = raw as Record<string, unknown>;
        const itemName = typeof item.name === "string" ? item.name.trim() : "";
        return itemName ? detectedForName(itemName, num(item.grams) || undefined) : [];
      });
      // The model named the dish but listed nothing: decompose the dish name.
      const items = await toMealItems(detected.length > 0 ? detected : name ? detectedForName(name) : []);

      const alternatives: MealAlternative[] = (Array.isArray(reply.alternatives) ? reply.alternatives : [])
        .filter((alt): alt is string => typeof alt === "string" && alt.trim().length > 0)
        .filter((alt) => normalize(alt) !== normalize(name))
        .slice(0, MAX_ALTERNATIVES)
        .map((alt, rank) => ({ label: alt.trim().toLowerCase(), score: confidence * (1 - (rank + 1) * 0.15) }));

      return {
        name: items.length > 0 && name ? titleCase(name) : UNIDENTIFIED_MEAL_NAME,
        items,
        alternatives,
      };
    },

    async barcode(code: string, locale: string): Promise<BarcodeProduct> {
      const clean = cleanBarcode(code);
      if (!clean) throw new ApiError("bad_request", "Barcode must contain digits");

      const cacheKey = `barcode:${clean}`;
      const cached = await cache.get<BarcodeProduct>(cacheKey, BARCODE_TTL_MS);
      if (cached) return cached;

      const product = await fetchOpenFoodFactsProduct(clean, locale);
      if (!product) throw new ApiError("not_found", "No product found for this barcode");
      await cache.set(cacheKey, product);
      return product;
    },
  };
}

function normalize(text: string): string {
  return text.toLowerCase().trim().replace(/\s+/g, " ");
}

function titleCase(text: string): string {
  return text
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function num(value: unknown): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? parseFloat(value) : NaN;
  return Number.isFinite(n) && n > 0 ? n : 0;
}
