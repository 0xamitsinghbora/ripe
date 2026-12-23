import { createHash, randomUUID } from "node:crypto";
import { computePhotoPerceptualHash } from "./perceptualHash";
import type { MealAnalysis, PersonalContext } from "../../../shared/api";
import { barcodeProductToFood, type BarcodeProduct } from "../../../shared/barcode";
import { isCoachTalk } from "../../../shared/capture/coachTalk";
import { LOW_CONFIDENCE, type Food, type MealAlternative, type MealItemInput, type MealItemReview } from "../../../shared/domain";
import { foodUnit } from "../../../shared/food/foodUnits";
import { nutritionLabelToFood, type NutritionLabel } from "../../../shared/nutritionLabel";
import buildMealItemInput from "../../../shared/nutrition/buildMealItemInput";
import macrosToKcal from "../../../shared/nutrition/macrosToKcal";
import { DAY_MS, normalizeName, round1, titleCase } from "../../../shared/math";
import { nutrientsOf } from "../../../shared/plans/nutrients";
import { findPlanFoodByName, INDIAN_FOOD_DATABASE, type FoodTemplate } from "../../../shared/plans/regionalDatabases";
import type { Ai, ModelImage } from "../ai/model";
import { correctionPrompt, photoReviewNote, photoSystemPrompt, photoUserPrompt, textDecomposePrompt } from "../ai/prompts";
import { CORRECTION_SCHEMA, PHOTO_SCHEMA, PREPARATIONS, TEXT_DECOMPOSE_SCHEMA } from "../ai/schemas";
import { FOOD_CATALOG, type CatalogEntry } from "../food/catalog/foodCatalog";
import type { FoodStore } from "../food/fdc/foodStore";
import { createSemanticFoodIndex, SEMANTIC_COSINE_THRESHOLD } from "../food/fdc/semanticVector";
import { indiaFoodToFood, type IndiaStore } from "../food/india/indiaStore";
import type { IndiaFood } from "../food/india/types";
import { pinnedFdcId } from "../food/fdc/queryPins";
import { applyCorrectionRules, correctionNames } from "../food/meal/applyCorrection";
import expandEntry from "../food/meal/expandEntry";
import parseDescription, { type DetectedItem } from "../food/meal/parseDescription";
import {
  blendGrams,
  HOUSEHOLD_UNITS,
  householdPortion,
  isBox,
  REFERENCE_KINDS,
  SCALE_UNITS,
  scaleGrams,
  scaleToGrams,
  type Box,
  type HouseholdUnit,
  type ReferenceKind,
  type ScaleUnit,
  unitAgrees,
} from "../food/meal/photoPortions";
import { densityOf, portionRange } from "../food/meal/portionPriors";
import { coversQuery, rankAcceptableCandidates } from "../food/meal/rankCandidates";
import { cleanBarcode, fetchOpenFoodFactsProduct } from "../food/off/openFoodFacts";
import { ApiError } from "../http";
import { coalesceLookup, type LookupCache } from "./cache";
import {
  applyScaleToDetected,
  computeMealGutHealth,
  containerMeasures,
  containersHashOf,
  countableServing,
  entryDefault,
  itemKcal,
  num,
  photoCatalog,
  photoProblems,
  planItem,
  readAiNutritionLabel,
  withBox,
  type Detected,
} from "./foodHelpers";

export { computeMealGutHealth };

const LOOKUP_MAX_AGE_MS = 30 * DAY_MS;
const MIN_CACHEABLE_PHOTO_BYTES = 1024;
const PHOTO_TIMEOUT_MS = 120_000;
const PHOTO_MAX_OUTPUT_TOKENS = 3072;
const SMALL_JSON_MAX_OUTPUT_TOKENS = 1024;
const MAX_ALTERNATIVES = 4;
const NO_FOOD_IN_TEXT = "There's no food in that. Try naming what you ate.";
const UNIDENTIFIED_MEAL_NAME = "Untitled meal";
const MAX_ITEM_GRAMS = 1500;
const INDIAN_PLAN_FOODS = new Set<FoodTemplate>(INDIAN_FOOD_DATABASE);

/** How a correction was read: by the rules, or by the model when the rules couldn't. */
type CorrectionMethod = "rules" | "model";

type CorrectionOptions = {
  /** The meal's photo, re-sent to the model with the correction. */
  image?: ModelImage;
  /** False enforces Zero-COGS by skipping the LLM fallback when rules cannot read the correction. */
  allowModel?: boolean;
  /** Runs before the model is called (limits, usage); throwing skips the model. */
  beforeModelCall?: () => void | Promise<void>;
};

export type FoodService = ReturnType<typeof createFoodService>;

/**
 * A detected food; `id` when the model picked it from the Indian food list,
 * `confidence` when the photo model rated this item on its own, and
 * `unsure` when the photo's unit and gram guesses disagreed.
 */
type Reference = { kind: ReferenceKind; box: Box };

/** The photo's plates and katoris, read defensively. */
function readReferences(raw: unknown): Reference[] {
  return (Array.isArray(raw) ? raw : []).flatMap((value): Reference[] => {
    const ref = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
    const kind = (REFERENCE_KINDS as readonly unknown[]).includes(ref.kind) ? (ref.kind as ReferenceKind) : undefined;
    return kind && isBox(ref.box) ? [{ kind, box: ref.box }] : [];
  });
}

/** The smallest plate or katori the food sits in (its box holds the food's centre). */
function referenceFor(box: Box, references: Reference[]): Reference | undefined {
  const cy = (box[0] + box[2]) / 2;
  const cx = (box[1] + box[3]) / 2;
  const size = (b: Box) => (b[2] - b[0]) * (b[3] - b[1]);
  return references
    .filter(({ box: r }) => cy >= r[0] && cy <= r[2] && cx >= r[1] && cx <= r[3] && size(r) >= size(box))
    .sort((a, b) => size(a.box) - size(b.box))[0];
}

type ToItemsOptions = {
  personal?: PersonalContext;
  /** Clamp guessed portions to the food's plausible range (photos). */
  clamp?: boolean;
  /** Typed words, not a recognized name: a searched food must account for most of them. */
  isTyped?: boolean;
};

/**
 * Everything that turns "what was eaten" into nutrient-complete meal items.
 *
 * The model only identifies foods and estimates their weight. Nutrients
 * always come from a food composition table, resolved deterministically:
 * the Indian database (IFCT 2017, INDB) first, then USDA FDC. A food none of
 * them has is reported as unmatched; nothing is estimated by a model.
 */
export function createFoodService(deps: {
  store: FoodStore;
  india: IndiaStore;
  ai: Ai;
  /** For meal photos and corrections with the photo; `ai` when unset. */
  photoAi?: Ai;
  /**
   * Blend photo portions with a size measured against the plate or katori
   *. Off until the weighed-plate eval shows it helps.
   */
  scalePortions?: boolean;
  /** Start meal photo analysis at low mediaResolution (~280 img tokens) and escalate to medium on retry. */
  twoPassPhotoResolution?: boolean;
  cache: LookupCache;
}) {
  const { store, india, ai, cache } = deps;
  const photoAi = deps.photoAi ?? ai;

  for (const fdcId of india.fdcAliasIds()) {
    if (!store.getFood(fdcId)) throw new Error(`India alias points at FDC ${String(fdcId)}, which isn't in the database`);
  }

  const catalogByLabel = new Map<string, CatalogEntry>(
    FOOD_CATALOG.map((entry) => [normalizeName(entry.label), entry])
  );
  const PHOTO_CATALOG = photoCatalog(india.photoCandidates());
  const PHOTO_SYSTEM_PROMPT = photoSystemPrompt(PHOTO_CATALOG);
  const promptFor = (personal: PersonalContext | undefined, review?: string) =>
    photoUserPrompt({ review, containers: personal?.containers ?? [] });

  /** `searched`: found only by the loose FDC text search, the least sure way. */
  type Resolved = { food: Food; india?: IndiaFood; searched?: boolean; tier?: 1 | 2 };

  /**
   * Indian database first (reviewed alias, then name match), then FDC (pinned
   * row, then ranked search). Null when no table has the food.
   */
  function resolve(query: string, preparation?: string): Resolved | null {
    const key = normalizeName(query);
    if (!key) return null;

    const alias = india.alias(key);
    if (alias) {
      if (alias.kind === "india") return { food: indiaFoodToFood(alias.food), india: alias.food, tier: 1 };
      const food = store.getFood(alias.fdcId);
      return food ? { food, tier: 1 } : null;
    }

    const match = india.match(key);
    if (match) return { food: indiaFoodToFood(match.food), india: match.food, tier: 1 };

    const pinned = pinnedFdcId(key);
    if (pinned !== undefined) {
      const food = store.getFood(pinned);
      if (food) return { food, tier: 1 };
    }

    // The photo model's cooking method steers the ranking ("fried egg" over
    // "egg, raw") when the name doesn't already say it.
    const candidates = store.searchCandidates(key);
    const prep = preparation && !key.split(" ").includes(preparation) ? preparation : undefined;
    const queries = prep ? [`${key} ${prep}`, key] : [key];
    for (const ranked of queries) {
      for (const candidate of rankAcceptableCandidates(ranked, candidates)) {
        const food = store.getFood(candidate.fdcId);
        if (food) return { food, searched: true, tier: 1 };
      }
    }

    // Tier-2 Hybrid BM25 + semantic cosine (>= 0.88) fallback when exact/token search misses.
    const vecMatch = semanticSearch(key);
    if (vecMatch) return vecMatch;
    return null;
  }

  let cachedSemanticIndex: ReturnType<typeof createSemanticFoodIndex> | null = null;
  function ensureSemanticIndex() {
    if (!cachedSemanticIndex) {
      const indiaEntries = india.photoCandidates().map((f) => ({
        id: f.id,
        name: f.name,
        source: "india" as const,
      }));
      const fdcEntries = store.names.map((name, i) => ({
        id: `fdc:${store.fdcIds[i]}`,
        name,
        source: "fdc" as const,
        fdcId: store.fdcIds[i],
      }));
      cachedSemanticIndex = createSemanticFoodIndex([...indiaEntries, ...fdcEntries]);
    }
    return cachedSemanticIndex;
  }
  function semanticSearch(query: string): Resolved | null {
    const results = ensureSemanticIndex().search(query, SEMANTIC_COSINE_THRESHOLD, 1);
    if (results.length === 0) return null;
    const top = results[0];
    if (top.source === "india") {
      const hit = india.get(top.id);
      if (hit) return { food: indiaFoodToFood(hit), india: hit, searched: true, tier: 2 };
    } else if (top.fdcId !== undefined) {
      const food = store.getFood(top.fdcId);
      if (food) return { food, searched: true, tier: 2 };
    }
    return null;
  }

  function toMealItems(
    detected: Detected[],
    options: ToItemsOptions = {},
  ): { items: MealItemInput[]; unmatched: string[]; maxTier: 1 | 2 } {
    const portions = options.personal?.portions ?? {};
    const items: MealItemInput[] = [];
    const unmatched: string[] = [];
    let maxTier: 1 | 2 = 1;
    for (const item of detected) {
      const plan = item.id ? undefined : findPlanFoodByName(item.name);
      const listed = item.id ? india.get(item.id) : undefined;
      const found: Resolved | null = listed
        ? { food: indiaFoodToFood(listed), india: listed, tier: 1 }
        : resolve(item.name, item.preparation);
      const isLoose = options.isTyped && found?.searched && found.tier === 1 && !coversQuery(item.name, found.food.name);
      const resolved = isLoose ? null : found;
      if (resolved?.tier === 2) maxTier = 2;
      // An Indian meal-plan dish (exact name, or short label beating a loose FDC match)
      // uses its own measured nutrients. Other regions' dishes resolve via FDC.
      const planDish =
        plan ?? (!listed && (!resolved || resolved.searched) ? findPlanFoodByName(item.name, { labels: true }) : undefined);
      if (planDish && INDIAN_PLAN_FOODS.has(planDish) && nutrientsOf(planDish.name)) {
        items.push(withBox(planItem(planDish.name, planDish.macrosPer100g, item.grams), item));
        continue;
      }
      if (!resolved) {
        unmatched.push(item.name);
        continue;
      }
      // "2 dosa": the table's own piece weight. INDB's per-100 g values are on
      // its own weight basis (its dosa is weighed near-dry), so its piece
      // weight is what keeps a piece's calories right.
      const piece = resolved.india && countableServing(resolved.india);
      let grams = item.pieces !== undefined && piece ? Math.round(item.pieces * piece) : item.grams;
      let review: MealItemReview | undefined;

      // A guessed amount: the user's usual portion of this food wins;
      // otherwise a photo guess far outside a normal portion is clamped and
      // flagged for a glance.
      const usual = item.estimated
        ? (portions[normalizeName(resolved.food.name)] ?? portions[normalizeName(item.name)])
        : undefined;
      if (usual !== undefined && usual > 0 && usual <= MAX_ITEM_GRAMS) {
        grams = Math.round(usual);
      } else if (options.clamp && item.estimated) {
        const typical = Math.max(resolved.india?.servingGrams ?? 0, entryDefault(item.name));
        const { min, max } = portionRange(typical);
        if (grams < min || grams > max) {
          grams = Math.min(max, Math.max(min, grams));
          review = "portion";
        }
      }
      if (!review && (item.unsure || (item.confidence !== undefined && item.confidence < LOW_CONFIDENCE))) review = "unsure";
      // Still the household amount's grams: a later edit can teach the vessel's size.
      const portion = item.portion && grams === item.grams && review !== "portion" ? { portion: item.portion } : {};

      items.push(withBox({ ...buildMealItemInput(resolved.food, grams), ...(review ? { review } : {}), ...portion }, item));
    }
    return { items, unmatched, maxTier };
  }

  /** Dishes the user renamed before: their name for it instead of ours. */
  function renamer(personal: PersonalContext | undefined): (name: string) => string {
    const renames = personal?.renames ?? {};
    return (name) => {
      const k = normalizeName(name);
      return (Object.hasOwn(renames, k) && renames[k].trim()) || name;
    };
  }

  /** A detected item under the user's name for it; a renamed item drops the list id it no longer matches. */
  function renameItems(detected: Detected[], personal: PersonalContext | undefined): Detected[] {
    const rename = renamer(personal);
    return detected.map((item) => {
      const name = rename(item.name);
      if (name === item.name) return item;
      const { id: _id, ...rest } = item;
      return { ...rest, name };
    });
  }

  /** A recognized name: a catalog dish expands into its ingredients. */
  function detectedForName(name: string, grams?: number): DetectedItem[] {
    const entry = catalogByLabel.get(normalizeName(name));
    if (entry) return expandEntry(entry, grams);
    if (grams && grams > 0) return [{ name, grams: Math.round(grams) }];
    return parseDescription(name).items;
  }

  type PhotoKind = "food" | "label" | "barcode";
  type AiLabelResult = { productName: string; count: number; label: NutritionLabel };
  type PhotoReply = {
    isFood: boolean;
    kind: PhotoKind;
    name: string;
    barcode?: string;
    scaleGrams?: number;
    label?: AiLabelResult;
    confidence: number;
    detected: Detected[];
    alternatives: string[];
  };

  /** Reads a photo reply defensively: the schema is asked for, not trusted. */
  function readPhotoReply(raw: unknown, personal?: PersonalContext): PhotoReply {
    const containers = new Map((personal?.containers ?? []).map((c) => [normalizeName(c.name), c.ml]));
    const reply = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const name = typeof reply.name === "string" ? reply.name.trim() : "";
    const rawItems = Array.isArray(reply.items) ? reply.items : [];
    const confidence = Math.min(1, Math.max(0, num(reply.confidence) || 0.5));
    const measures = containerMeasures(personal);
    const references = readReferences(reply.references);

    const rawKind = reply.kind;
    const kind: PhotoKind =
      rawKind === "label" || rawKind === "barcode" || rawKind === "food" ? rawKind : "food";
    const cleanedBarcode = typeof reply.barcode === "string" ? cleanBarcode(reply.barcode) : "";
    const barcode = cleanedBarcode.length >= 6 ? cleanedBarcode : undefined;

    const rawScale = reply.scale && typeof reply.scale === "object" ? (reply.scale as Record<string, unknown>) : undefined;
    const scaleUnit =
      rawScale && (SCALE_UNITS as readonly unknown[]).includes(rawScale.unit)
        ? (rawScale.unit as ScaleUnit)
        : undefined;
    const scaleGramsTotal = rawScale && scaleUnit ? scaleToGrams(num(rawScale.value), scaleUnit) : undefined;
    const label = readAiNutritionLabel(reply.label, name);

    let detected = rawItems.flatMap((raw): Detected[] => {
      const item = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
      const itemName = typeof item.name === "string" ? item.name.trim() : "";
      const grams = num(item.grams) || undefined;
      const pieces = num(item.pieces) || undefined;
      const id = typeof item.id === "string" ? item.id.trim() : "";
      const preparation =
        typeof item.preparation === "string" && (PREPARATIONS as readonly string[]).includes(item.preparation)
          ? item.preparation
          : undefined;
      const confidence =
        typeof item.confidence === "number" && item.confidence >= 0 && item.confidence <= 1
          ? { confidence: item.confidence }
          : {};
      const listed = id ? india.get(id) : undefined;

      // In one of the user's own containers: ml × fill × density, worked out
      // here, not guessed by the model.
      const containerMl = typeof item.container === "string" ? containers.get(normalizeName(item.container)) : undefined;
      const fill = Math.min(1.2, num(item.fill));
      const foodName = itemName || listed?.name || "";
      const measured =
        containerMl && fill >= 0.05 ? Math.round(containerMl * fill * densityOf(foodName)) : undefined;
      const box = isBox(item.box) ? { box: item.box } : {};
      // "¾ katori": converted with the user's own katori, or the household
      // measure at the size learned from their edits, in place of a raw gram
      // guess -- but only when the two roughly agree. A
      // wrong unit or fill otherwise wins silently: keep the guess, flag it.
      const unit = (HOUSEHOLD_UNITS as readonly unknown[]).includes(item.unit) ? (item.unit as HouseholdUnit) : undefined;
      const household = unit ? householdPortion(unit, num(item.amount), foodName, measures, personal?.unitScale) : undefined;
      const agrees = household === undefined || unitAgrees(household.grams, grams);
      const fromUnit = agrees ? household : undefined;
      const unsure = agrees ? {} : { unsure: true as const };
      // A heaped food measured against its plate, blended with the guess.
      const reference = deps.scalePortions && box.box ? referenceFor(box.box, references) : undefined;
      const scaled = reference && box.box ? scaleGrams({ name: foodName, box: box.box }, reference) : undefined;
      const guessed = blendGrams(fromUnit?.grams ?? grams, scaled);
      const portion = fromUnit?.portion && scaled === undefined ? fromUnit.portion : undefined;

      // Picked from the Indian food list: that food, at the model's weight
      // or piece count (turned into grams with the table's piece weight).
      if (listed) {
        const name = itemName || listed.name;
        if (measured) return [{ id, name, grams: measured, ...confidence, ...box }];
        const fallback = guessed ?? listed.servingGrams ?? entryDefault(itemName);
        return [
          {
            id,
            name,
            grams: Math.round(fallback),
            ...(pieces ? { pieces } : { estimated: true, ...(portion ? { portion } : {}) }),
            ...confidence,
            ...unsure,
            ...box,
          },
        ];
      }
      if (!itemName) return [];
      const unitRule = pieces && !measured && !guessed ? foodUnit(itemName) : undefined;
      const fromPieces =
        pieces && unitRule && (unitRule.unit === "piece" || unitRule.unit === "slice")
          ? Math.round(pieces * unitRule.gramsPerUnit)
          : pieces && !measured && !guessed
            ? Math.round(pieces * entryDefault(itemName))
            : undefined;
      // A dish that expands into ingredients: the outline goes on its first one.
      const expanded = detectedForName(itemName, measured ?? guessed ?? fromPieces);
      const keepPieces = pieces && expanded.length === 1 && !measured ? { pieces } : {};
      return expanded.map((d, i) => ({
        ...d,
        ...keepPieces,
        ...(preparation ? { preparation } : {}),
        ...confidence,
        ...unsure,
        estimated: !measured && d.pieces === undefined && !keepPieces.pieces,
        // A single food at the unit's grams; a dish shared out over ingredients isn't one vessel's worth.
        ...(portion && !measured && expanded.length === 1 && d.pieces === undefined && !keepPieces.pieces && d.grams === guessed
          ? { portion }
          : {}),
        ...(i === 0 ? box : {}),
      }));
    });

    if (scaleGramsTotal && detected.length > 0) {
      detected = applyScaleToDetected(detected, scaleGramsTotal);
    }

    const alternatives = (Array.isArray(reply.alternatives) ? reply.alternatives : []).filter(
      (alt): alt is string => typeof alt === "string" && alt.trim().length > 0
    );
    // "isFood": false, or (from a reply without the flag) nothing named at all.
    const hasSubject = detected.length > 0 || name.length > 0 || Boolean(barcode) || Boolean(label);
    const isFood = reply.isFood === false ? false : hasSubject;
    return {
      isFood,
      kind,
      name,
      ...(barcode ? { barcode } : {}),
      ...(scaleGramsTotal ? { scaleGrams: scaleGramsTotal } : {}),
      ...(label ? { label } : {}),
      confidence,
      detected,
      alternatives,
    };
  }

  function resolvePhoto(reply: PhotoReply, personal?: PersonalContext): { items: MealItemInput[]; unmatched: string[] } {
    const rename = renamer(personal);
    let detected = reply.detected.length > 0 ? renameItems(reply.detected, personal) : [];
    // The user renamed this whole dish before and it's a single food: rename that food too.
    const renamedMeal = rename(reply.name);
    if (renamedMeal !== reply.name && detected.length === 1 && detected[0].name === reply.detected[0]?.name) {
      const { id: _id, ...rest } = detected[0];
      detected = [{ ...rest, name: renamedMeal }];
    }
    // The model named the dish but listed nothing: decompose the dish name.
    if (detected.length === 0 && reply.name) detected = detectedForName(renamedMeal);
    return toMealItems(detected, { personal, clamp: true });
  }

  /** Asks the model for edit operations and applies the ones that are safe. Null: nothing usable. */
  async function correctWithModel(
    previous: DetectedItem[],
    correction: string,
    options: CorrectionOptions
  ): Promise<DetectedItem[] | null> {
    await options.beforeModelCall?.();
    const reply = (await (options.image ? photoAi : ai).json(correctionPrompt(previous, correction, options.image !== undefined), {
      images: options.image ? [options.image] : undefined,
      timeoutMs: PHOTO_TIMEOUT_MS,
      schema: CORRECTION_SCHEMA,
      maxOutputTokens: SMALL_JSON_MAX_OUTPUT_TOKENS,
    })) as Record<string, unknown> | null;
    const ops = Array.isArray(reply?.ops) ? reply.ops : [];

    const items: (DetectedItem | null)[] = previous.map((item) => ({ ...item }));
    const added: DetectedItem[] = [];
    let applied = 0;
    for (const raw of ops) {
      const op = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
      const name = typeof op.name === "string" ? op.name.trim().slice(0, 200) : "";
      const grams = Math.min(MAX_ITEM_GRAMS, Math.round(num(op.grams)));
      if (op.op === "add") {
        if (!name) continue;
        added.push({ name, grams: grams || entryDefault(name) });
        applied++;
        continue;
      }
      // Edits to an existing item: only one the user's words name.
      const index = typeof op.item === "number" ? op.item : -1;
      const target = Number.isInteger(index) ? items[index] : undefined;
      if (!target || !correctionNames(target, correction)) continue;
      if (op.op === "remove") {
        items[index] = null;
      } else if (op.op === "scale") {
        const factor = num(op.factor);
        if (factor < 0.1 || factor > 5) continue;
        items[index] = { ...target, grams: Math.max(1, Math.min(MAX_ITEM_GRAMS, Math.round(target.grams * factor))) };
      } else if (op.op === "replace") {
        if (!name) continue;
        items[index] = { name, grams: grams || target.grams };
      } else {
        continue;
      }
      applied++;
    }
    const result = [...items.filter((item): item is DetectedItem => item !== null), ...added];
    return applied > 0 && result.length > 0 ? result : null;
  }

  async function lookupBarcode(code: string, locale: string): Promise<BarcodeProduct> {
    const clean = cleanBarcode(code);
    if (!clean) throw new ApiError("bad_request", "Barcode must contain digits");

    const cacheKey = `barcode:${clean}`;
    const MISS_TTL_MS = 60 * 60 * 1000;
    const cached = await coalesceLookup<BarcodeProduct | { notFound: true }>(
      cache,
      cacheKey,
      LOOKUP_MAX_AGE_MS,
      async () => {
        const hit = await fetchOpenFoodFactsProduct(clean, locale);
        return hit ?? { notFound: true as const };
      },
      () => true,
    );
    if ("notFound" in cached) {
      // Negative cache uses a shorter 1-hour TTL so newly listed products show up quickly.
      const miss = await cache.get<{ notFound: true }>(cacheKey, MISS_TTL_MS);
      if (miss && "notFound" in miss) {
        throw new ApiError("not_found", "No product found for this barcode");
      }
      const retried = await fetchOpenFoodFactsProduct(clean, locale);
      if (!retried) {
        await cache.set(cacheKey, { notFound: true as const });
        throw new ApiError("not_found", "No product found for this barcode");
      }
      await cache.set(cacheKey, retried);
      return retried;
    }
    return cached;
  }

  // Bounded LRU cache for hot deterministic text analyses (no personal context, no AI call).
  const HOT_TEXT_CACHE_MAX = 512;
  const hotTextCache = new Map<string, MealAnalysis>();
  function readHotText(key: string): MealAnalysis | undefined {
    const hit = hotTextCache.get(key);
    if (!hit) return undefined;
    hotTextCache.delete(key);
    hotTextCache.set(key, hit);
    return hit;
  }
  function writeHotText(key: string, value: MealAnalysis): void {
    if (hotTextCache.size >= HOT_TEXT_CACHE_MAX) {
      const oldest = hotTextCache.keys().next().value;
      if (oldest !== undefined) hotTextCache.delete(oldest);
    }
    hotTextCache.set(key, value);
  }

  return {
    warmSemanticIndex: (): number => ensureSemanticIndex().size,

    resolveFood: (query: string): Food | null => resolve(query)?.food ?? null,

    async analyzeText(
      description: string,
      personal?: PersonalContext,
      options?: { allowModel?: boolean; beforeModelCall?: () => void | Promise<void> },
    ): Promise<MealAnalysis> {
      if (isCoachTalk(description)) throw new ApiError("not_food", NO_FOOD_IN_TEXT);
      const isPlainDeterministic = !personal && !options?.allowModel;
      const hotKey = isPlainDeterministic ? normalizeName(description) : undefined;
      if (hotKey) {
        const cachedHot = readHotText(hotKey);
        if (cachedHot) return cachedHot;
      }
      const { mealName, items } = parseDescription(description, {
        containers: containerMeasures(personal),
        unitScale: personal?.unitScale,
      });
      const renamed = renameItems(items, personal);
      const name = renamed.some((item, i) => item.name !== items[i].name)
        ? parseDescription(renamed.map((item) => item.name).join(", ")).mealName
        : mealName;
      const firstPass = toMealItems(renamed, { personal, isTyped: true });
      const buildAnalysis = (
        mealTitle: string,
        pass: { items: MealItemInput[]; unmatched: string[] },
        tier: 1 | 2 | 3,
      ): MealAnalysis => ({
        name: mealTitle || "Meal",
        items: pass.items,
        unmatched: pass.unmatched,
        alternatives: [],
        resolutionTier: tier,
        gutHealth: computeMealGutHealth(pass.items),
      });
      if (firstPass.unmatched.length === 0) {
        const result = buildAnalysis(name, firstPass, firstPass.maxTier);
        if (hotKey) writeHotText(hotKey, result);
        return result;
      }

      // Tier-3 Text Fallback with normalized-hash global caching ($0 repeat hits, gated by paid eligibility).
      const cacheKey = `text-decompose:${normalizeName(description)}`;
      type CachedTextDecompose = { mealName?: string; items: { name: string; grams: number }[] };
      let cached = await cache.get<CachedTextDecompose>(cacheKey, LOOKUP_MAX_AGE_MS);
      if (!cached && options?.allowModel) {
        try {
          cached = await coalesceLookup<CachedTextDecompose | null>(
            cache,
            cacheKey,
            LOOKUP_MAX_AGE_MS,
            async () => {
              await options.beforeModelCall?.();
              const raw = await ai.json(textDecomposePrompt(description), {
                timeoutMs: 25_000,
                schema: TEXT_DECOMPOSE_SCHEMA,
                maxOutputTokens: SMALL_JSON_MAX_OUTPUT_TOKENS,
              });
              if (raw && typeof raw === "object" && Array.isArray((raw as Record<string, unknown>).items)) {
                const r = raw as Record<string, unknown>;
                if (r.isFood === false) throw new ApiError("not_food", NO_FOOD_IN_TEXT);
                const parsedItems = (r.items as unknown[])
                  .map((it) => {
                    const o = (it ?? {}) as Record<string, unknown>;
                    const itemName = typeof o.name === "string" ? o.name.trim().slice(0, 120) : "";
                    const grams = num(o.grams);
                    return itemName && grams > 0 ? { name: itemName, grams: Math.min(MAX_ITEM_GRAMS, Math.round(grams)) } : null;
                  })
                  .filter((x): x is { name: string; grams: number } => x !== null)
                  .slice(0, 12);
                if (parsedItems.length > 0) {
                  return {
                    mealName: typeof r.mealName === "string" ? r.mealName.trim() : undefined,
                    items: parsedItems,
                  };
                }
              }
              return null;
            },
            (val) => val !== null && val.items.length > 0,
          );
        } catch (error) {
          if (error instanceof ApiError && error.code === "not_food") throw error;
          cached = null;
        }
      }

      if (cached && cached.items.length > 0) {
        const decomposed = toMealItems(
          cached.items.map((it) => ({ name: it.name, grams: it.grams, estimated: true })),
          { personal },
        );
        if (decomposed.items.length > 0) {
          return buildAnalysis(cached.mealName || name, decomposed, 3);
        }
      }

      return buildAnalysis(name, firstPass, firstPass.maxTier);
    },

    /**
     * Rules first; when they can't read the correction, the model proposes
     * edit operations, which are applied here, and only to items the user named.
     */
    async analyzeCorrection(
      previous: DetectedItem[],
      correction: string,
      options: CorrectionOptions = {}
    ): Promise<{ analysis: MealAnalysis; method: CorrectionMethod; items: DetectedItem[] }> {
      const rules = applyCorrectionRules(previous, correction);
      let corrected = rules.items;
      let method: CorrectionMethod = "rules";
      if (!rules.understood && options.allowModel !== false) {
        const fromModel = await correctWithModel(previous, correction, options).catch((error: unknown) => {
          // The rules' guess still stands; a limit hit is the caller's to report.
          if (error instanceof ApiError && error.code === "rate_limited") throw error;
          return null;
        });
        if (fromModel) {
          corrected = fromModel;
          method = "model";
        }
      }
      const resolvedCorrection = toMealItems(corrected);
      return {
        analysis: {
          name: parseDescription(corrected.map((item) => item.name).join(", ")).mealName,
          items: resolvedCorrection.items,
          unmatched: resolvedCorrection.unmatched,
          alternatives: [],
          resolutionTier: method === "model" ? 3 : resolvedCorrection.maxTier,
          gutHealth: computeMealGutHealth(resolvedCorrection.items),
        },
        method,
        items: corrected,
      };
    },

    /** A name the user picked: logged as named (no renames), at their usual portion when the amount is a guess. */
    analyzeLabel(label: string, personal?: PersonalContext): Promise<MealAnalysis> {
      // Strip OCR nutrition-facts boilerplate (numbers/units/per-serving clauses) and cap tokens before FDC search.
      const cleaned = label
        .replace(/\b\d+(?:\.\d+)?\s*(?:kcal|cal|kj|mg|mcg|ug|iu|g|ml|oz|%)?\b/gi, " ")
        .replace(/\b(?:nutrition\s*facts|serving\s*size|servings?\s*per|calories|total\s*fat|saturated\s*fat|trans\s*fat|cholesterol|sodium|total\s*carbohydrate|dietary\s*fiber|total\s*sugars|added\s*sugars|protein|vitamin|calcium|iron|potassium|daily\s*value)\b/gi, " ")
        .replace(/\s+/g, " ")
        .trim()
        .split(" ")
        .slice(0, 8)
        .join(" ");
      const searchLabel = cleaned || label.slice(0, 48);
      const resolvedLabel = toMealItems(detectedForName(searchLabel), { personal: { portions: personal?.portions } });
      return Promise.resolve({
        name: titleCase(label),
        items: resolvedLabel.items,
        unmatched: resolvedLabel.unmatched,
        alternatives: [],
        resolutionTier: resolvedLabel.maxTier,
        gutHealth: computeMealGutHealth(resolvedLabel.items),
      });
    },

    /**
     * Checks cached photo analysis by client-supplied SHA-256 or dHash before any bytes are uploaded.
     * Applies caller `personal` renames/portions locally on cache hit.
     */
    async checkPhotoHash(request: {
      sha256?: string;
      dHash?: string;
      personal?: PersonalContext;
    }): Promise<{ hit: true; analysis: MealAnalysis } | { hit: false }> {
      const containersHash = containersHashOf(request.personal);
      const shaKey = request.sha256 ? `photo-reply:${request.sha256.toLowerCase()}:${containersHash}` : null;
      const dHashKey = request.dHash ? `photo-dhash:${request.dHash.toLowerCase()}:${containersHash}` : null;

      let cachedReply = shaKey ? await cache.get<PhotoReply>(shaKey, LOOKUP_MAX_AGE_MS) : null;
      if (!cachedReply && dHashKey) {
        cachedReply = await cache.get<PhotoReply>(dHashKey, LOOKUP_MAX_AGE_MS);
      }
      if (!cachedReply || !cachedReply.isFood || cachedReply.kind !== "food") {
        return { hit: false };
      }
      const resolved = resolvePhoto(cachedReply, request.personal);
      if (resolved.items.length === 0) return { hit: false };
      const mealName = renamer(request.personal)(cachedReply.name);
      const alternatives: MealAlternative[] = cachedReply.alternatives
        .filter((alt) => normalizeName(alt) !== normalizeName(cachedReply.name) && normalizeName(alt) !== normalizeName(mealName))
        .slice(0, MAX_ALTERNATIVES)
        .map((alt, rank) => ({ label: alt.trim().toLowerCase(), score: cachedReply.confidence * (1 - (rank + 1) * 0.15) }));
      return {
        hit: true,
        analysis: {
          name: mealName ? titleCase(mealName) : UNIDENTIFIED_MEAL_NAME,
          items: resolved.items,
          unmatched: resolved.unmatched,
          alternatives,
          confidence: cachedReply.confidence,
          resolutionTier: 3,
          gutHealth: computeMealGutHealth(resolved.items),
        },
      };
    },

    /**
     * Identifies a photo's contents automatically: barcode, nutrition label, or
     * food (including kitchen-scale weight/unit and discrete piece counts).
     * Throws `not_food` when there are none.
     */
    async analyzePhoto(
      image: ModelImage,
      personal?: PersonalContext,
      options: { locale?: string; beforeModelCall?: () => void | Promise<void> } = {}
    ): Promise<MealAnalysis> {
      const canCacheBytes = image.data.byteLength >= MIN_CACHEABLE_PHOTO_BYTES;
      const containersHash = containersHashOf(personal);
      const photoCacheKey = canCacheBytes
        ? `photo-reply:${createHash("sha256").update(image.data).digest("hex")}:${containersHash}`
        : null;
      const dHash = canCacheBytes ? computePhotoPerceptualHash(image.data) : null;
      const photoDHashKey = dHash ? `photo-dhash:${dHash}:${containersHash}` : null;

      let cachedReply = photoCacheKey ? await cache.get<PhotoReply>(photoCacheKey, LOOKUP_MAX_AGE_MS) : null;
      if (!cachedReply && photoDHashKey) {
        cachedReply = await cache.get<PhotoReply>(photoDHashKey, LOOKUP_MAX_AGE_MS);
      }
      const fromCache = cachedReply !== null;
      let first: PhotoReply;
      if (cachedReply) {
        first = cachedReply;
      } else {
        await options.beforeModelCall?.();
        first = readPhotoReply(
          await photoAi.json(promptFor(personal), {
            systemInstruction: PHOTO_SYSTEM_PROMPT,
            images: [image],
            timeoutMs: PHOTO_TIMEOUT_MS,
            schema: PHOTO_SCHEMA,
            maxOutputTokens: PHOTO_MAX_OUTPUT_TOKENS,
            ...(deps.twoPassPhotoResolution ? { mediaResolution: "low" } : {}),
          }),
          personal
        );
      }
      if (!first.isFood) throw new ApiError("not_food", "There's no food in this photo. Try another one.");

      const locale = options.locale ?? "en-IN";

      // 1. Barcode detected in the photo: resolve product from OpenFoodFacts.
      if ((first.kind === "barcode" || (first.detected.length === 0 && !first.label)) && first.barcode) {
        const product = await lookupBarcode(first.barcode, locale).catch((err: unknown) => {
          if (!(err instanceof ApiError && err.code === "not_found")) {
            console.warn("[foods] photo barcode lookup failed:", first.barcode, err);
          }
          return null;
        });
        if (product && !product.noNutrition) {
          if (photoCacheKey && !fromCache) await cache.set(photoCacheKey, first);
          const count = first.label?.count ?? 1;
          const grams = Math.round((product.servingGrams > 0 ? product.servingGrams : 100) * count);
          const item = buildMealItemInput(barcodeProductToFood(product), grams);
          return {
            name: product.name,
            items: [item],
            unmatched: [],
            alternatives: [],
            confidence: first.confidence,
            resolutionTier: 1,
            gutHealth: computeMealGutHealth([item]),
          };
        }
        // If barcode failed or lacked nutrition, fall through to an extracted label or detected food if present.
        if (!first.label && first.detected.length === 0) {
          if (product?.noNutrition) {
            throw new ApiError(
              "not_found",
              `Found ${product.name}, but its nutrition isn't on file. Try a closer photo of the nutrition label.`
            );
          }
          if (first.kind === "barcode") {
            throw new ApiError(
              "not_found",
              "Couldn't find that barcode in the product database. Try photographing the nutrition label or the food."
            );
          }
        }
      }

      // 2. Nutrition label detected in the photo: convert extracted label nutrients directly.
      if ((first.kind === "label" || first.detected.length === 0) && first.label) {
        if (photoCacheKey && !fromCache) await cache.set(photoCacheKey, first);
        const { productName, count, label } = first.label;
        const resolvedName = renamer(personal)(productName);
        const food = nutritionLabelToFood(label, resolvedName, `label:${first.barcode ?? randomUUID()}`);
        const grams = Math.max(1, Math.round((label.servingGrams ?? 100) * count));
        const item = buildMealItemInput(food, grams);
        return {
          name: titleCase(resolvedName),
          items: [item],
          unmatched: [],
          alternatives: [],
          confidence: first.confidence,
          resolutionTier: 3,
          gutHealth: computeMealGutHealth([item]),
        };
      }

      // 3. Food / meal (with optional scale reading and piece counts).
      let answer = first;
      let resolved = resolvePhoto(first, personal);
      if (!fromCache) {
        const problems = photoProblems(resolved.items, resolved.unmatched, first.confidence, first.scaleGrams !== undefined);
        if (problems.length > 0) {
          const note = photoReviewNote(
            resolved.items.map((item) => ({ name: item.name, grams: item.grams, kcal: itemKcal(item) })),
            problems
          );
          try {
            await options.beforeModelCall?.();
            const second = readPhotoReply(
              await photoAi.json(promptFor(personal, note), {
                systemInstruction: PHOTO_SYSTEM_PROMPT,
                images: [image],
                timeoutMs: PHOTO_TIMEOUT_MS,
                schema: PHOTO_SCHEMA,
                maxOutputTokens: PHOTO_MAX_OUTPUT_TOKENS,
                ...(deps.twoPassPhotoResolution ? { mediaResolution: "medium" } : {}),
              }),
              personal
            );
            const reviewed = second.isFood ? resolvePhoto(second, personal) : null;
            if (reviewed && reviewed.items.length > 0) {
              answer = second;
              resolved = reviewed;
            }
          } catch {
            // Best effort: keep the first answer.
          }
        }
        if (resolved.items.length > 0) {
          if (photoCacheKey) await cache.set(photoCacheKey, answer);
          if (photoDHashKey && answer.confidence >= 0.8) {
            await cache.set(photoDHashKey, answer);
          }
        }
      }

      const mealName = renamer(personal)(answer.name);
      const alternatives: MealAlternative[] = answer.alternatives
        .filter((alt) => normalizeName(alt) !== normalizeName(answer.name) && normalizeName(alt) !== normalizeName(mealName))
        .slice(0, MAX_ALTERNATIVES)
        .map((alt, rank) => ({ label: alt.trim().toLowerCase(), score: answer.confidence * (1 - (rank + 1) * 0.15) }));

      return {
        name: resolved.items.length > 0 && mealName ? titleCase(mealName) : UNIDENTIFIED_MEAL_NAME,
        items: resolved.items,
        unmatched: resolved.unmatched,
        alternatives,
        confidence: answer.confidence,
        resolutionTier: 3,
        gutHealth: computeMealGutHealth(resolved.items),
      };
    },

    barcode: lookupBarcode,

    resolveCatalogFood(query: string) {
      const hit = resolve(query);
      if (!hit) return null;
      const rawId = String(hit.food.identity.id);
      const foodId = hit.food.identity.source === "fdc" ? `fdc_${rawId}` : rawId;
      const { protein, carbs, fat } = hit.food.macroNutrients;
      const nutrients = hit.food.nutrients as { energyKcal?: number } | undefined;
      const energy = nutrients?.energyKcal ?? NaN;
      const calories = Number.isFinite(energy) && energy > 0 ? energy : macrosToKcal({ protein, carbs, fat });
      return {
        foodId,
        name: hit.food.name || query,
        macrosPer100g: {
          calories: round1(calories),
          protein: round1(protein),
          carbs: round1(carbs),
          fat: round1(fat),
        },
      };
    },
  };
}

