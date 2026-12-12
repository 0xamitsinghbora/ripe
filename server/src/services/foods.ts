import type { MealAnalysis, PersonalContext } from "../../../shared/api";
import type { BarcodeProduct } from "../../../shared/barcode";
import { LOW_CONFIDENCE, type Food, type MealAlternative, type MealItemInput, type MealItemReview } from "../../../shared/domain";
import buildMealItemInput from "../../../shared/nutrition/buildMealItemInput";
import buildPlanMealItemInput from "../../../shared/nutrition/buildPlanMealItemInput";
import { nutrientsOf } from "../../../shared/plans/nutrients";
import { findPlanFoodByName, INDIAN_FOOD_DATABASE, type FoodTemplate } from "../../../shared/plans/regionalDatabases";
import type { Ai, ModelImage } from "../ai/model";
import { correctionPrompt, photoPrompt, photoReviewNote, textDecomposePrompt } from "../ai/prompts";
import { CORRECTION_SCHEMA, PHOTO_SCHEMA, PREPARATIONS, TEXT_DECOMPOSE_SCHEMA } from "../ai/schemas";
import { FOOD_CATALOG, type CatalogEntry } from "../food/catalog/foodCatalog";
import type { FoodStore } from "../food/fdc/foodStore";
import { createSemanticFoodIndex, SEMANTIC_COSINE_THRESHOLD } from "../food/fdc/semanticVector";
import { indiaFoodToFood, type IndiaStore } from "../food/india/indiaStore";
import type { IndiaFood } from "../food/india/types";
import { pinnedFdcId } from "../food/fdc/queryPins";
import { applyCorrectionRules, correctionNames } from "../food/meal/applyCorrection";
import expandEntry, { entryGrams } from "../food/meal/expandEntry";
import parseDescription, { type DetectedItem } from "../food/meal/parseDescription";
import {
  blendGrams,
  HOUSEHOLD_UNITS,
  householdPortion,
  isBox,
  REFERENCE_KINDS,
  scaleGrams,
  type Box,
  type HouseholdUnit,
  type ReferenceKind,
  unitAgrees,
} from "../food/meal/photoPortions";
import { densityOf, portionRange } from "../food/meal/portionPriors";
import { rankAcceptableCandidates } from "../food/meal/rankCandidates";
import { cleanBarcode, fetchOpenFoodFactsProduct } from "../food/off/openFoodFacts";
import { ApiError } from "../http";
import type { LookupCache } from "./cache";

const DAY_MS = 24 * 60 * 60 * 1000;
const BARCODE_TTL_MS = 30 * DAY_MS;
const PHOTO_TIMEOUT_MS = 120_000;
const MAX_ALTERNATIVES = 4;
const UNIDENTIFIED_MEAL_NAME = "Untitled meal";
const MAX_ITEM_GRAMS = 1500;
const INDIAN_PLAN_FOODS = new Set<FoodTemplate>(INDIAN_FOOD_DATABASE);

/** Past these, a photo's first answer gets a second look (see `photoProblems`). */
export const PHOTO_CHECKS = { itemGrams: 800, mealKcal: 2500, confidence: 0.5 } as const;

/** How a correction was read: by the rules, or by the model when the rules couldn't. */
export type CorrectionMethod = "rules" | "model";

export type CorrectionOptions = {
  /** The meal's photo, re-sent to the model with the correction. */
  image?: ModelImage;
  /** False enforces Zero-COGS by skipping the LLM fallback when rules cannot read the correction (ISS-100). */
  allowModel?: boolean;
  /** Runs before the model is called (limits, usage); throwing skips the model. */
  beforeModelCall?: () => void | Promise<void>;
};

export type FoodService = ReturnType<typeof createFoodService>;

/**
 * A detected food; `id` when the model picked it from the Indian food list,
 * `confidence` when the photo model rated this item on its own.
 */
/** `unsure`: the photo's unit and gram guesses disagreed (ISS-059). */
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
  /** Clamp guessed portions to the food's plausible range (photos, ISS-038). */
  clamp?: boolean;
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
  /** For meal photos and corrections with the photo (ISS-053); `ai` when unset. */
  photoAi?: Ai;
  /**
   * Blend photo portions with a size measured against the plate or katori
   * (ISS-054). Off until the weighed-plate eval (ISS-052) shows it helps.
   */
  scalePortions?: boolean;
  cache: LookupCache;
}) {
  const { store, india, ai, cache } = deps;
  const photoAi = deps.photoAi ?? ai;

  for (const fdcId of india.fdcAliasIds()) {
    if (!store.getFood(fdcId)) throw new Error(`India alias points at FDC ${String(fdcId)}, which isn't in the database`);
  }

  const catalogByLabel = new Map<string, CatalogEntry>(
    FOOD_CATALOG.map((entry) => [normalize(entry.label), entry])
  );
  const PHOTO_CATALOG = photoCatalog(india.photoCandidates());
  const PHOTO_PROMPT = photoPrompt(PHOTO_CATALOG);
  const promptFor = (personal: PersonalContext | undefined, review?: string) => {
    const containers = personal?.containers ?? [];
    return containers.length === 0 && !review ? PHOTO_PROMPT : photoPrompt(PHOTO_CATALOG, { review, containers });
  };

  /** `searched`: found only by the loose FDC text search, the least sure way. */
  type Resolved = { food: Food; india?: IndiaFood; searched?: boolean; tier?: 1 | 2 };

  /**
   * Indian database first (reviewed alias, then name match), then FDC (pinned
   * row, then ranked search). Null when no table has the food.
   */
  function resolve(query: string, preparation?: string): Resolved | null {
    const key = normalize(query);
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

    // Tier-2 Hybrid BM25 + semantic cosine (>= 0.88) fallback when exact/token search misses (ISS-086, ISS-097).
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
        id: `fdc_name_${i}`,
        name,
        source: "fdc" as const,
      }));
      cachedSemanticIndex = createSemanticFoodIndex([...indiaEntries, ...fdcEntries]);
    }
    const results = cachedSemanticIndex.search(query, SEMANTIC_COSINE_THRESHOLD, 1);
    if (results.length === 0) return null;
    const top = results[0];
    if (top.source === "india") {
      const hit = india.get(top.id);
      if (hit) return { food: indiaFoodToFood(hit), india: hit, searched: true, tier: 2 };
    } else {
      const cands = store.searchCandidates(top.name, 5);
      const exact = cands.find((c) => c.name === top.name) ?? cands.at(0);
      if (exact) {
        const food = store.getFood(exact.fdcId);
        if (food) return { food, searched: true, tier: 2 };
      }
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
      // An Indian meal-plan dish by its exact name (logged from the plan or
      // Quick log, now back in a correction): its own measured nutrients,
      // never a table search that could land on an unrelated food (ISS-047).
      // Other regions' dishes resolve as before: FDC knows them.
      const plan = item.id ? undefined : findPlanFoodByName(item.name);
      if (plan && INDIAN_PLAN_FOODS.has(plan) && nutrientsOf(plan.name)) {
        items.push(withBox(planItem(plan.name, plan.macrosPer100g, item.grams), item));
        continue;
      }
      const listed = item.id ? india.get(item.id) : undefined;
      const resolved = listed ? { food: indiaFoodToFood(listed), india: listed, tier: 1 as const } : resolve(item.name, item.preparation);
      if (resolved?.tier === 2) maxTier = 2;
      // No Indian table row: a plan dish by its short label ("Paneer Bhurji",
      // "Rajma Chawal") beats a loose FDC search (Swiss cheese, kidney).
      // Indian dishes only: FDC does the rest of the world's foods well.
      const planDish = !listed && (!resolved || resolved.searched) ? findPlanFoodByName(item.name, { labels: true }) : undefined;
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

      // A guessed amount: the user's usual portion of this food wins (ISS-042);
      // otherwise a photo guess far outside a normal portion is clamped and
      // flagged for a glance (ISS-038).
      const usual = item.estimated ? portions[normalize(resolved.food.name.en)] : undefined;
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
      // Still the household amount's grams: a later edit can teach the vessel's size (ISS-058).
      const portion = item.portion && grams === item.grams && review !== "portion" ? { portion: item.portion } : {};

      items.push(withBox({ ...buildMealItemInput(resolved.food, grams), ...(review ? { review } : {}), ...portion }, item));
    }
    return { items, unmatched, maxTier };
  }

  /** Dishes the user renamed before (ISS-042): their name for it instead of ours. */
  function renamer(personal: PersonalContext | undefined): (name: string) => string {
    const renames = personal?.renames ?? {};
    return (name) => {
      const k = normalize(name);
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
    const entry = catalogByLabel.get(normalize(name));
    if (entry) return expandEntry(entry, grams ?? entryGrams(entry));
    if (grams && grams > 0) return [{ name, grams: Math.round(grams) }];
    return parseDescription(name).items;
  }

  type PhotoReply = { isFood: boolean; name: string; confidence: number; detected: Detected[]; alternatives: string[] };

  /** Reads a photo reply defensively: the schema is asked for, not trusted. */
  function readPhotoReply(raw: unknown, personal?: PersonalContext): PhotoReply {
    const containers = new Map((personal?.containers ?? []).map((c) => [normalize(c.name), c.ml]));
    const reply = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const name = typeof reply.name === "string" ? reply.name.trim() : "";
    const rawItems = Array.isArray(reply.items) ? reply.items : [];
    const confidence = Math.min(1, Math.max(0, num(reply.confidence) || 0.5));
    const measures = containerMeasures(personal);
    const references = readReferences(reply.references);

    const detected = rawItems.flatMap((raw): Detected[] => {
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
      // here, not guessed by the model (ISS-041).
      const containerMl = typeof item.container === "string" ? containers.get(normalize(item.container)) : undefined;
      const fill = Math.min(1.2, num(item.fill));
      const foodName = itemName || listed?.name || "";
      const measured =
        containerMl && fill >= 0.05 ? Math.round(containerMl * fill * densityOf(foodName)) : undefined;
      const box = isBox(item.box) ? { box: item.box } : {};
      // "¾ katori": converted with the user's own katori, or the household
      // measure at the size learned from their edits, in place of a raw gram
      // guess (ISS-055, ISS-058) -- but only when the two roughly agree. A
      // wrong unit or fill otherwise wins silently: keep the guess, flag it (ISS-059).
      const unit = (HOUSEHOLD_UNITS as readonly unknown[]).includes(item.unit) ? (item.unit as HouseholdUnit) : undefined;
      const household = unit ? householdPortion(unit, num(item.amount), foodName, measures, personal?.unitScale) : undefined;
      const agrees = household === undefined || unitAgrees(household.grams, grams);
      const fromUnit = agrees ? household : undefined;
      const unsure = agrees ? {} : { unsure: true as const };
      // A heaped food measured against its plate, blended with the guess (ISS-054).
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
      // A dish that expands into ingredients: the outline goes on its first one.
      const expanded = detectedForName(itemName, measured ?? guessed);
      return expanded.map((d, i) => ({
        ...d,
        ...(preparation ? { preparation } : {}),
        ...confidence,
        ...unsure,
        estimated: !measured && d.pieces === undefined,
        // A single food at the unit's grams; a dish shared out over ingredients isn't one vessel's worth.
        ...(portion && !measured && expanded.length === 1 && d.pieces === undefined && d.grams === guessed ? { portion } : {}),
        ...(i === 0 ? box : {}),
      }));
    });

    const alternatives = (Array.isArray(reply.alternatives) ? reply.alternatives : []).filter(
      (alt): alt is string => typeof alt === "string" && alt.trim().length > 0
    );
    // "isFood": false, or (from a reply without the flag) nothing named at all.
    const isFood = reply.isFood === false ? false : detected.length > 0 || name.length > 0;
    return { isFood, name, confidence, detected, alternatives };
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

  return {
    resolveFood: (query: string): Food | null => resolve(query)?.food ?? null,

    async analyzeText(
      description: string,
      personal?: PersonalContext,
      options?: { allowModel?: boolean; beforeModelCall?: () => void | Promise<void> },
    ): Promise<MealAnalysis> {
      const { mealName, items } = parseDescription(description, {
        containers: containerMeasures(personal),
        unitScale: personal?.unitScale,
      });
      const renamed = renameItems(items, personal);
      const name = renamed.some((item, i) => item.name !== items[i].name)
        ? parseDescription(renamed.map((item) => item.name).join(", ")).mealName
        : mealName;
      const firstPass = toMealItems(renamed, { personal });
      if (firstPass.unmatched.length === 0) {
        return {
          name: name || "Meal",
          items: firstPass.items,
          unmatched: firstPass.unmatched,
          alternatives: [],
          resolutionTier: firstPass.maxTier,
          gutHealth: computeMealGutHealth(firstPass.items),
        };
      }

      // Tier-3 Text Fallback with normalized-hash global caching ($0 repeat hits, gated by paid eligibility) (ISS-086).
      const cacheKey = `text-decompose:v1:${normalize(description)}`;
      type CachedTextDecompose = { mealName?: string; items: { name: string; grams: number }[] };
      let cached = await cache.get<CachedTextDecompose>(cacheKey, BARCODE_TTL_MS);
      if (!cached && options?.allowModel) {
        try {
          await options.beforeModelCall?.();
          const raw = await ai.json(textDecomposePrompt(description), {
            timeoutMs: 25_000,
            schema: TEXT_DECOMPOSE_SCHEMA,
          });
          if (raw && typeof raw === "object" && Array.isArray((raw as Record<string, unknown>).items)) {
            const r = raw as Record<string, unknown>;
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
              cached = {
                mealName: typeof r.mealName === "string" ? r.mealName.trim() : undefined,
                items: parsedItems,
              };
              await cache.set(cacheKey, cached, BARCODE_TTL_MS);
            }
          }
        } catch {
          cached = null;
        }
      }

      if (cached && cached.items.length > 0) {
        const decomposed = toMealItems(
          cached.items.map((it) => ({ name: it.name, grams: it.grams, estimated: true })),
          { personal },
        );
        if (decomposed.items.length > 0) {
          return {
            name: cached.mealName || name || "Meal",
            items: decomposed.items,
            unmatched: decomposed.unmatched,
            alternatives: [],
            resolutionTier: 3,
            gutHealth: computeMealGutHealth(decomposed.items),
          };
        }
      }

      return {
        name: name || "Meal",
        items: firstPass.items,
        unmatched: firstPass.unmatched,
        alternatives: [],
        resolutionTier: firstPass.maxTier,
        gutHealth: computeMealGutHealth(firstPass.items),
      };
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
          if (error instanceof ApiError && (error.code === "rate_limited" || error.code === "payment_required")) throw error;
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
     * Identifies a photo's foods. Throws `not_food` when there are none. A
     * first answer that fails a sanity check (see `photoProblems`) gets one
     * second look with the photo; if that look fails, the first answer stands.
     */
    async analyzePhoto(image: ModelImage, personal?: PersonalContext): Promise<MealAnalysis> {
      const first = readPhotoReply(
        await photoAi.json(promptFor(personal), { images: [image], timeoutMs: PHOTO_TIMEOUT_MS, schema: PHOTO_SCHEMA }),
        personal
      );
      if (!first.isFood) throw new ApiError("not_food", "There's no food in this photo. Try another one.");

      let answer = first;
      let resolved = resolvePhoto(first, personal);
      const problems = photoProblems(resolved.items, resolved.unmatched, first.confidence);
      if (problems.length > 0) {
        const note = photoReviewNote(
          resolved.items.map((item) => ({ name: item.name.en, grams: item.grams, kcal: itemKcal(item) })),
          problems
        );
        try {
          const second = readPhotoReply(
            await photoAi.json(promptFor(personal, note), { images: [image], timeoutMs: PHOTO_TIMEOUT_MS, schema: PHOTO_SCHEMA }),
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

      const mealName = renamer(personal)(answer.name);
      const alternatives: MealAlternative[] = answer.alternatives
        .filter((alt) => normalize(alt) !== normalize(answer.name) && normalize(alt) !== normalize(mealName))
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

    resolveCatalogFood(query: string) {
      const hit = resolve(query);
      if (!hit) return null;
      const rawId = String(hit.food.identity.id);
      const foodId = hit.food.identity.source === "fdc" ? `fdc_${rawId}` : rawId;
      const { protein, carbs, fat } = hit.food.macroNutrients;
      const nutrients = hit.food.nutrients as { energyKcal?: number } | undefined;
      const energy = nutrients?.energyKcal ?? NaN;
      const calories = Number.isFinite(energy) && energy > 0 ? energy : protein * 4 + carbs * 4 + fat * 9;
      return {
        foodId,
        name: hit.food.name.en || query,
        macrosPer100g: {
          calories: Math.round(calories * 10) / 10,
          protein: Math.round(protein * 10) / 10,
          carbs: Math.round(carbs * 10) / 10,
          fat: Math.round(fat * 10) / 10,
        },
      };
    },
  };
}

/** ml per measure from the user's containers (the first of each kind), for the text parser. */
/** A meal item with the photo box of the food it came from. */
function withBox(input: MealItemInput, item: Detected): MealItemInput {
  return item.box ? { ...input, box: item.box } : input;
}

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

/** A plan food at `grams`, with the plan's measured nutrients. */
function planItem(name: string, per100g: { protein: number; fat: number; carbs: number }, grams: number): MealItemInput {
  const f = grams / 100;
  return buildPlanMealItemInput(
    { name, grams, macros: { protein: per100g.protein * f, fat: per100g.fat * f, carbs: per100g.carbs * f } },
    `plan:${normalize(name)}`
  );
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

function itemKcal(item: MealItemInput): number {
  return (item.grams * item.macrosPer100g.calories) / 100;
}

/** Sanity checks on a photo's resolved foods; each failure is a reason for a second look. */
export function photoProblems(items: MealItemInput[], unmatched: string[], confidence: number): string[] {
  const problems: string[] = [];
  const heavy = items.filter((item) => item.grams > PHOTO_CHECKS.itemGrams);
  if (heavy.length > 0) problems.push(`${heavy.map((item) => item.name.en).join(", ")} weighs over ${PHOTO_CHECKS.itemGrams} g`);
  const kcal = items.reduce((sum, item) => sum + itemKcal(item), 0);
  if (kcal > PHOTO_CHECKS.mealKcal) problems.push(`the meal comes to about ${Math.round(kcal)} kcal`);
  if (unmatched.length > 0) problems.push(`${unmatched.join(", ")} matched no food in the tables (use a more common name)`);
  if (confidence < PHOTO_CHECKS.confidence) problems.push(`the first look was unsure (confidence ${confidence.toFixed(2)})`);
  const clamped = items.filter((item) => item.review === "portion");
  if (clamped.length > 0) problems.push(`the portion of ${clamped.map((item) => item.name.en).join(", ")} was outside a normal serving`);
  return problems;
}

const PROBIOTIC_FOOD_RE = /\b(curd|dahi|yogurt|yoghurt|kefir|buttermilk|chaas|lassi|kimchi|kanji|sauerkraut)\b/i;
const PREBIOTIC_FOOD_RE = /\b(dal|daal|lentil|chana|rajma|chickpea|moong|oats|oatmeal|onion|garlic|banana|barley|flax|apple|beans?)\b/i;

/** Deterministic gut-health summary across resolved meal items (ISS-097). */
export function computeMealGutHealth(items: readonly MealItemInput[]): {
  prebioticScore: number;
  probioticCfuTier: number;
} {
  let prebioticScore = 0;
  let probioticCfuTier = 0;
  const seenPrebiotic = new Set<string>();
  for (const item of items) {
    const name = item.name.en.toLowerCase();
    const tpl = findPlanFoodByName(item.name.en, { labels: true });
    const hasProbiotic = tpl ? tpl.profile.gut.includes("probiotic") : PROBIOTIC_FOOD_RE.test(name);
    const hasPrebiotic = tpl ? tpl.profile.gut.includes("prebiotic") : PREBIOTIC_FOOD_RE.test(name);
    if (hasProbiotic) {
      probioticCfuTier = Math.max(probioticCfuTier, /\b(curd|dahi|yogurt|yoghurt|kefir|kimchi|kanji)\b/i.test(name) ? 2 : 1);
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
    prebioticScore: Math.round(prebioticScore * 10) / 10,
    probioticCfuTier,
  };
}
