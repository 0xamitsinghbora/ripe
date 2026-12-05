import type { MealAnalysis } from "../../../shared/api";
import type { BarcodeProduct } from "../../../shared/barcode";
import type { Food, MealAlternative, MealItemInput } from "../../../shared/domain";
import buildMealItemInput from "../../../shared/nutrition/buildMealItemInput";
import type { Ai, ModelImage } from "../ai/model";
import { photoPrompt } from "../ai/prompts";
import { FOOD_CATALOG, type CatalogEntry } from "../food/catalog/foodCatalog";
import type { FoodStore } from "../food/fdc/foodStore";
import { indiaFoodToFood, type IndiaStore } from "../food/india/indiaStore";
import type { IndiaFood } from "../food/india/types";
import { pinnedFdcId } from "../food/fdc/queryPins";
import applyCorrection from "../food/meal/applyCorrection";
import expandEntry, { entryGrams } from "../food/meal/expandEntry";
import parseDescription, { type DetectedItem } from "../food/meal/parseDescription";
import { rankAcceptableCandidates } from "../food/meal/rankCandidates";
import { cleanBarcode, fetchOpenFoodFactsProduct } from "../food/off/openFoodFacts";
import { ApiError } from "../http";
import type { LookupCache } from "./cache";

const DAY_MS = 24 * 60 * 60 * 1000;
const BARCODE_TTL_MS = 30 * DAY_MS;
const PHOTO_TIMEOUT_MS = 120_000;
const MAX_ALTERNATIVES = 4;
const UNIDENTIFIED_MEAL_NAME = "Untitled meal";

export type FoodService = ReturnType<typeof createFoodService>;

/** A detected food; `id` when the model picked it from the Indian food list. */
type Detected = DetectedItem & { id?: string };

/**
 * Everything that turns "what was eaten" into nutrient-complete meal items.
 *
 * The model only identifies foods and estimates their weight. Nutrients
 * always come from a food composition table, resolved deterministically:
 * the Indian database (IFCT 2017, INDB) first, then USDA FDC. A food none of
 * them has is reported as unmatched; nothing is estimated by a model.
 */
export function createFoodService(deps: { store: FoodStore; india: IndiaStore; ai: Ai; cache: LookupCache }) {
  const { store, india, ai, cache } = deps;

  for (const fdcId of india.fdcAliasIds()) {
    if (!store.getFood(fdcId)) throw new Error(`India alias points at FDC ${String(fdcId)}, which isn't in the database`);
  }

  const catalogByLabel = new Map<string, CatalogEntry>(
    FOOD_CATALOG.map((entry) => [normalize(entry.label), entry])
  );
  const PHOTO_PROMPT = photoPrompt(photoCatalog(india.photoCandidates()));

  type Resolved = { food: Food; india?: IndiaFood };

  /**
   * Indian database first (reviewed alias, then name match), then FDC (pinned
   * row, then ranked search). Null when no table has the food.
   */
  function resolve(query: string): Resolved | null {
    const key = normalize(query);
    if (!key) return null;

    const alias = india.alias(key);
    if (alias) {
      if (alias.kind === "india") return { food: indiaFoodToFood(alias.food), india: alias.food };
      const food = store.getFood(alias.fdcId);
      return food ? { food } : null;
    }

    const match = india.match(key);
    if (match) return { food: indiaFoodToFood(match.food), india: match.food };

    const pinned = pinnedFdcId(key);
    if (pinned !== undefined) {
      const food = store.getFood(pinned);
      if (food) return { food };
    }

    for (const candidate of rankAcceptableCandidates(key, store.searchCandidates(key))) {
      const food = store.getFood(candidate.fdcId);
      if (food) return { food };
    }
    return null;
  }

  function toMealItems(detected: Detected[]): { items: MealItemInput[]; unmatched: string[] } {
    const items: MealItemInput[] = [];
    const unmatched: string[] = [];
    for (const item of detected) {
      const listed = item.id ? india.get(item.id) : undefined;
      const resolved = listed ? { food: indiaFoodToFood(listed), india: listed } : resolve(item.name);
      if (!resolved) {
        unmatched.push(item.name);
        continue;
      }
      // "2 dosa": the table's own piece weight. INDB's per-100 g values are on
      // its own weight basis (its dosa is weighed near-dry), so its piece
      // weight is what keeps a piece's calories right.
      const piece = resolved.india && countableServing(resolved.india);
      const grams = item.pieces !== undefined && piece ? Math.round(item.pieces * piece) : item.grams;
      items.push(buildMealItemInput(resolved.food, grams));
    }
    return { items, unmatched };
  }

  /** A recognized name: a catalog dish expands into its ingredients. */
  function detectedForName(name: string, grams?: number): DetectedItem[] {
    const entry = catalogByLabel.get(normalize(name));
    if (entry) return expandEntry(entry, grams ?? entryGrams(entry));
    if (grams && grams > 0) return [{ name, grams: Math.round(grams) }];
    return parseDescription(name).items;
  }

  return {
    resolveFood: (query: string): Food | null => resolve(query)?.food ?? null,

    analyzeText(description: string): Promise<MealAnalysis> {
      const { mealName, items } = parseDescription(description);
      return Promise.resolve({ name: mealName || "Meal", ...toMealItems(items), alternatives: [] });
    },

    analyzeCorrection(previous: DetectedItem[], correction: string): Promise<MealAnalysis> {
      const corrected = applyCorrection(previous, correction);
      return Promise.resolve({
        name: parseDescription(corrected.map((item) => item.name).join(", ")).mealName,
        ...toMealItems(corrected),
        alternatives: [],
      });
    },

    analyzeLabel(label: string): Promise<MealAnalysis> {
      return Promise.resolve({
        name: titleCase(label),
        ...toMealItems(detectedForName(label)),
        alternatives: [],
      });
    },

    async analyzePhoto(image: ModelImage): Promise<MealAnalysis> {
      const reply = (await ai.json(PHOTO_PROMPT, {
        images: [image],
        timeoutMs: PHOTO_TIMEOUT_MS,
      })) as Record<string, unknown>;

      const name = typeof reply.name === "string" ? reply.name.trim() : "";
      const rawItems = Array.isArray(reply.items) ? reply.items : [];
      const confidence = Math.min(1, Math.max(0, num(reply.confidence) || 0.5));

      const detected = rawItems.flatMap((raw): Detected[] => {
        const item = raw as Record<string, unknown>;
        const itemName = typeof item.name === "string" ? item.name.trim() : "";
        const grams = num(item.grams) || undefined;
        const pieces = num(item.pieces) || undefined;
        const id = typeof item.id === "string" ? item.id.trim() : "";
        // Picked from the Indian food list: that food, at the model's weight
        // or piece count (turned into grams with the table's piece weight).
        const listed = id ? india.get(id) : undefined;
        if (listed) {
          const fallback = grams ?? listed.servingGrams ?? entryDefault(itemName);
          return [{ id, name: itemName || listed.name, grams: Math.round(fallback), ...(pieces ? { pieces } : {}) }];
        }
        return itemName ? detectedForName(itemName, grams) : [];
      });
      // The model named the dish but listed nothing: decompose the dish name.
      const { items, unmatched } = toMealItems(detected.length > 0 ? detected : name ? detectedForName(name) : []);

      const alternatives: MealAlternative[] = (Array.isArray(reply.alternatives) ? reply.alternatives : [])
        .filter((alt): alt is string => typeof alt === "string" && alt.trim().length > 0)
        .filter((alt) => normalize(alt) !== normalize(name))
        .slice(0, MAX_ALTERNATIVES)
        .map((alt, rank) => ({ label: alt.trim().toLowerCase(), score: confidence * (1 - (rank + 1) * 0.15) }));

      return {
        name: items.length > 0 && name ? titleCase(name) : UNIDENTIFIED_MEAL_NAME,
        items,
        unmatched,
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

/** Default grams for a food with no weight from the model. */
function entryDefault(name: string): number {
  return parseDescription(name).items[0]?.grams ?? 100;
}

/** Household units INDB servings come in that can be counted on a plate. */
const COUNTABLE_UNITS = /^(chapati|roti|parantha|paratha|poori|puri|idli|dosa|vada|piece|slice|egg|biscuit|cookie|cutlet|samosa|ladoo|kachori|pakora|uttapam|sandwich|roll|tikki|bhatura|naan)$/i;

/**
 * The Indian food list the photo model picks from: one line per food, with a
 * countable serving's weight where INDB gives one ("1 idli = 25 g"), which
 * anchors the model's portion estimate. Bowl and plate servings are left out:
 * INDB's vary too much to help.
 */
/** Grams of one piece of a food, where INDB serves it by a countable unit. */
function countableServing(food: IndiaFood): number | undefined {
  return food.servingUnit && food.servingGrams && COUNTABLE_UNITS.test(food.servingUnit) ? food.servingGrams : undefined;
}

function photoCatalog(foods: IndiaFood[]): string {
  return foods
    .map((f) => {
      const piece = countableServing(f);
      const serving = piece ? ` (1 ${String(f.servingUnit)} = ${String(piece)} g)` : "";
      return `${f.id} | ${f.name}${serving}`;
    })
    .join("\n");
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
