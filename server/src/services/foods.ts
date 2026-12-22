import { createHash, randomUUID } from "node:crypto";
import { computePhotoPerceptualHash } from "./perceptualHash";
import type { MealAnalysis, PersonalContext } from "../../../shared/api";
import { barcodeProductToFood, type BarcodeProduct } from "../../../shared/barcode";
import { isCoachTalk } from "../../../shared/capture/coachTalk";
import { LOW_CONFIDENCE, type Food, type MealAlternative, type MealItemInput, type MealItemReview } from "../../../shared/domain";
import { foodUnit } from "../../../shared/food/foodUnits";
import { nutritionLabelToFood, type NutritionLabel } from "../../../shared/nutritionLabel";
import buildMealItemInput from "../../../shared/nutrition/buildMealItemInput";
import buildPlanMealItemInput from "../../../shared/nutrition/buildPlanMealItemInput";
import macrosToKcal from "../../../shared/nutrition/macrosToKcal";
import { DAY_MS, fnv1a32, normalizeName, round1, titleCase } from "../../../shared/math";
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

/** Past these, a photo's first answer gets a second look (see `photoProblems`). */
const PHOTO_CHECKS = { itemGrams: 800, mealKcal: 2500, confidence: 0.45 } as const;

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
type Detected = DetectedItem & { id?: string; confidence?: number; box?: Box; unsure?: true };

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
  function semanticSearch(query: string): Resolved | null {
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
    const results = cachedSemanticIndex.search(query, SEMANTIC_COSINE_THRESHOLD, 1);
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
    const product = await coalesceLookup(
      cache,
      cacheKey,
      LOOKUP_MAX_AGE_MS,
      () => fetchOpenFoodFactsProduct(clean, locale),
      (hit) => hit !== null,
    );
    if (!product) throw new ApiError("not_found", "No product found for this barcode");
    return product;
  }

  return {
    resolveFood: (query: string): Food | null => resolve(query)?.food ?? null,

    async analyzeText(
      description: string,
      personal?: PersonalContext,
      options?: { allowModel?: boolean; beforeModelCall?: () => void | Promise<void> },
    ): Promise<MealAnalysis> {
      if (isCoachTalk(description)) throw new ApiError("not_food", NO_FOOD_IN_TEXT);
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
        return buildAnalysis(name, firstPass, firstPass.maxTier);
      }

      // Tier-3 Text Fallback with normalized-hash global caching ($0 repeat hits, gated by paid eligibility).
      const cacheKey = `text-decompose:v2:${normalizeName(description)}`;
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
      const resolvedLabel = toMealItems(detectedForName(label), { personal: { portions: personal?.portions } });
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
      const containersHash = fnv1a32(
        JSON.stringify(
          (request.personal?.containers ?? [])
            .map((c) => ({ n: normalizeName(c.name), k: c.kind, m: Math.round(c.ml) }))
            .sort((a, b) => a.n.localeCompare(b.n)),
        ),
      );
      const shaKey = request.sha256 ? `photo-reply:v1:${request.sha256.toLowerCase()}:${containersHash}` : null;
      const dHashKey = request.dHash ? `photo-dhash:v1:${request.dHash.toLowerCase()}:${containersHash}` : null;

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
      const containersHash = fnv1a32(
        JSON.stringify(
          (personal?.containers ?? [])
            .map((c) => ({ n: normalizeName(c.name), k: c.kind, m: Math.round(c.ml) }))
            .sort((a, b) => a.n.localeCompare(b.n)),
        ),
      );
      const photoCacheKey = canCacheBytes
        ? `photo-reply:v1:${createHash("sha256").update(image.data).digest("hex")}:${containersHash}`
        : null;
      const dHash = canCacheBytes ? computePhotoPerceptualHash(image.data) : null;
      const photoDHashKey = dHash ? `photo-dhash:v1:${dHash}:${containersHash}` : null;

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
        const product = await lookupBarcode(first.barcode, locale).catch(() => null);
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

/** A meal item with the photo box of the food it came from. */
function withBox(input: MealItemInput, item: Detected): MealItemInput {
  return item.box ? { ...input, box: item.box } : input;
}

/** ml per measure from the user's containers (the first of each kind), for the text parser. */
function containerMeasures(personal: PersonalContext | undefined): Record<string, number> {
  const measures: Record<string, number> = {};
  for (const container of personal?.containers ?? []) measures[container.kind] ??= container.ml;
  return measures;
}

/** Default grams for a food with no weight from the model. */
function entryDefault(name: string): number {
  return parseDescription(name).items[0]?.grams ?? 100;
}

/** Household units INDB servings come in that can be counted on a plate. */
const COUNTABLE_UNITS = /^(chapati|roti|parantha|paratha|poori|puri|idli|dosa|vada|piece|slice|egg|biscuit|cookie|cutlet|samosa|ladoo|kachori|pakora|uttapam|sandwich|roll|tikki|bhatura|naan)$/i;

/** Canonical piece weights overriding outlier INDB mini-servings (e.g. 25 g mini idli). */
const CANONICAL_PIECE_GRAMS: Record<string, number> = {
  "indb:ASC144": 40,
};

/** Grams of one piece of a food, where INDB serves it by a countable unit. */
function countableServing(food: IndiaFood): number | undefined {
  if (food.id in CANONICAL_PIECE_GRAMS) return CANONICAL_PIECE_GRAMS[food.id];
  return food.servingUnit && food.servingGrams && COUNTABLE_UNITS.test(food.servingUnit) ? food.servingGrams : undefined;
}

/**
 * The Indian food list the photo model picks from: one line per food, with a
 * countable serving's weight where INDB gives one ("1 idli = 25 g"), which
 * anchors the model's portion estimate. Bowl and plate servings are left out:
 * INDB's vary too much to help.
 */
function photoCatalog(foods: IndiaFood[]): string {
  return foods
    .map((f) => {
      const piece = countableServing(f);
      const serving = piece ? ` (1 ${String(f.servingUnit)} = ${String(piece)} g)` : "";
      return `${f.id} | ${f.name}${serving}`;
    })
    .join("\n");
}

/** A plan food at `grams`, with the plan's measured nutrients. */
function planItem(name: string, per100g: { protein: number; fat: number; carbs: number }, grams: number): MealItemInput {
  const f = grams / 100;
  return buildPlanMealItemInput(
    { name, grams, macros: { protein: per100g.protein * f, fat: per100g.fat * f, carbs: per100g.carbs * f } },
    `plan:${normalizeName(name)}`
  );
}

function nonNegNum(value: unknown): number | undefined {
  const n = typeof value === "number" ? value : typeof value === "string" ? parseFloat(value) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

const KJ_PER_KCAL = 4.184;

function readAiNutritionLabel(
  raw: unknown,
  fallbackName: string
): { productName: string; count: number; label: NutritionLabel } | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const basis = r.basis === "per_serving" ? "per_serving" : "per_100g";
  const rawServing = num(r.servingGrams);
  const servingGrams = rawServing > 0 && rawServing <= 2000 ? rawServing : undefined;
  const rawCount = num(r.count);
  const count = rawCount > 0 && rawCount <= 20 ? rawCount : 1;
  const productName =
    (typeof r.productName === "string" && r.productName.trim()) || fallbackName.trim() || "Packaged Food";

  const effectiveServing = basis === "per_serving" ? (servingGrams ?? 100) : servingGrams;
  const scale = basis === "per_serving" && effectiveServing ? 100 / effectiveServing : 1;

  const protein = (nonNegNum(r.proteinG) ?? 0) * scale;
  const carbs = (nonNegNum(r.carbsG) ?? 0) * scale;
  const fat = (nonNegNum(r.fatG) ?? 0) * scale;
  const rawKcal = nonNegNum(r.energyKcal);
  const fromMacros = 4 * protein + 4 * carbs + 9 * fat;
  let kcal = rawKcal !== undefined ? rawKcal * scale : fromMacros;
  if (fromMacros > 0 && Math.abs(kcal / fromMacros - KJ_PER_KCAL) < 0.6) kcal /= KJ_PER_KCAL;

  if (kcal <= 0 || kcal > 950 || protein + carbs + fat > 105) return undefined;

  const opt = (key: string) => {
    const v = nonNegNum(r[key]);
    return v !== undefined ? round1(v * scale) : undefined;
  };
  const sugar = opt("sugarG");
  const addedSugar = opt("addedSugarG");
  const fiber = opt("fiberG");
  const saturatedFat = opt("saturatedFatG");
  const transFat = opt("transFatG");
  const cholesterolMg = opt("cholesterolMg");
  const sodiumMg = opt("sodiumMg");

  return {
    productName,
    count,
    label: {
      ...(effectiveServing ? { servingGrams: round1(effectiveServing) } : {}),
      per100g: {
        kcal: Math.round(kcal),
        protein: round1(protein),
        carbs: round1(carbs),
        fat: round1(fat),
        ...(sugar !== undefined ? { sugar } : {}),
        ...(addedSugar !== undefined ? { addedSugar } : {}),
        ...(fiber !== undefined ? { fiber } : {}),
        ...(saturatedFat !== undefined ? { saturatedFat } : {}),
        ...(transFat !== undefined ? { transFat } : {}),
        ...(cholesterolMg !== undefined ? { cholesterolMg } : {}),
        ...(sodiumMg !== undefined ? { sodiumMg } : {}),
      },
    },
  };
}

function applyScaleToDetected<T extends { grams: number; pieces?: number; estimated?: boolean; unsure?: true; portion?: unknown }>(
  detected: T[],
  scaleGramsTotal: number
): T[] {
  if (detected.length === 0) return detected;
  if (detected.length === 1) {
    const { pieces: _p, unsure: _u, portion: _po, ...rest } = detected[0];
    return [{ ...rest, grams: scaleGramsTotal, estimated: false } as T];
  }
  const total = detected.reduce((sum, item) => sum + item.grams, 0);
  if (total <= 0) return detected;
  const needsRescale = Math.abs(total - scaleGramsTotal) / scaleGramsTotal > 0.1;
  const ratio = needsRescale ? scaleGramsTotal / total : 1;
  return detected.map((item) => {
    const { pieces: _p, unsure: _u, portion: _po, ...rest } = item;
    return {
      ...rest,
      grams: Math.max(1, Math.round(item.grams * ratio)),
      estimated: false,
    } as T;
  });
}

function num(value: unknown): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? parseFloat(value) : NaN;
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function itemKcal(item: MealItemInput): number {
  return (item.grams * item.macrosPer100g.calories) / 100;
}

/** Sanity checks on a photo's resolved foods; each failure is a reason for a second look. */
function photoProblems(
  items: MealItemInput[],
  unmatched: string[],
  confidence: number,
  hasScale = false
): string[] {
  const problems: string[] = [];
  if (!hasScale) {
    const heavy = items.filter((item) => item.grams > PHOTO_CHECKS.itemGrams);
    if (heavy.length > 0) problems.push(`${heavy.map((item) => item.name).join(", ")} weighs over ${PHOTO_CHECKS.itemGrams} g`);
  }
  const kcal = items.reduce((sum, item) => sum + itemKcal(item), 0);
  if (kcal > PHOTO_CHECKS.mealKcal) problems.push(`the meal comes to about ${Math.round(kcal)} kcal`);
  // Only re-run the full vision call when half or more of the meal failed to match;
  // single unmatched sides and clamped portions stand with their UI review flags.
  if (unmatched.length > 0 && (items.length === 0 || unmatched.length >= items.length)) {
    problems.push(`${unmatched.join(", ")} matched no food in the tables (use a more common name)`);
  }
  if (confidence < PHOTO_CHECKS.confidence) problems.push(`the first look was unsure (confidence ${confidence.toFixed(2)})`);
  return problems;
}

const PROBIOTIC_FOOD_RE = /\b(curd|dahi|yogurt|yoghurt|kefir|buttermilk|chaas|lassi|kimchi|kanji|neeragaram|sauerkraut)\b/i;
const PREBIOTIC_FOOD_RE = /\b(dal|daal|lentil|chana|rajma|chickpea|moong|oats|oatmeal|onion|garlic|banana|barley|flax|apple|beans?)\b/i;

/** Deterministic gut-health summary across resolved meal items. */
export function computeMealGutHealth(items: readonly MealItemInput[]): {
  prebioticScore: number;
  probioticCfuTier: number;
} {
  let prebioticScore = 0;
  let probioticCfuTier = 0;
  const seenPrebiotic = new Set<string>();
  for (const item of items) {
    const name = item.name.toLowerCase();
    const tpl = findPlanFoodByName(item.name, { labels: true });
    const hasProbiotic = tpl ? tpl.profile.gut.includes("probiotic") : PROBIOTIC_FOOD_RE.test(name);
    const hasPrebiotic = tpl ? tpl.profile.gut.includes("prebiotic") : PREBIOTIC_FOOD_RE.test(name);
    if (hasProbiotic) {
      probioticCfuTier = Math.max(probioticCfuTier, /\b(curd|dahi|yogurt|yoghurt|kefir|kimchi|kanji|neeragaram)\b/i.test(name) ? 2 : 1);
    }
    if (hasPrebiotic && !seenPrebiotic.has(name)) {
      seenPrebiotic.add(name);
      prebioticScore += 1;
    }
  }
  const totalFiber = items.reduce((s, it) => {
    const f = it.microsPer100g.fiber;
    return s + (f * it.grams) / 100;
  }, 0);
  if (totalFiber >= 5) prebioticScore += 0.5;
  return {
    prebioticScore: round1(prebioticScore),
    probioticCfuTier,
  };
}
