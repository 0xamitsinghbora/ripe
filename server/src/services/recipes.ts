import type {
  BatchPrepRequest,
  BatchPrepStep,
  BatchPrepTimeline,
  MealRecipe,
  MealRecipeIngredient,
  MealRecipeRequest,
  RecipeCatalogResponse,
  RecipeCatalogSource,
  RecipeCravingRequest,
  RecipeImportUrlRequest,
  RecipeRateRequest,
  RecipeRateResponse,
  RecipeScalingType,
} from "../../../shared/api";
import type { MacroNutrients } from "../../../shared/domain";
import { DAY_MS, fnv1a32, round1, titleCase } from "../../../shared/math";
import { foodMinutes, hasOwnCookSpec, mealMinutes } from "../../../shared/plans/cookTime";
import type { Ai } from "../ai/model";
import {
  batchPrepPrompt,
  cravingRecipePrompt,
  importRecipeTextPrompt,
  mealRecipeSystemPrompt,
  mealRecipeUserPrompt,
} from "../ai/prompts";
import {
  BATCH_PREP_SCHEMA,
  CRAVING_OR_IMPORT_RECIPE_SCHEMA,
  CRAVING_RECIPE_SCHEMA,
  RECIPE_SCHEMA,
} from "../ai/schemas";
import { ApiError } from "../http";
import { fetchPublicPage, parsePublicUrl, UnsafeUrlError } from "../net/publicFetch";
import {
  allergyRecipeKey,
  baseRecipeKey,
  recipeAllergies,
  recipeDiet,
  recipeFoods,
  recipeKitchen,
  type KitchenToken,
  type RecipeDiet,
  type RecipeFood,
} from "../plans/recipes/recipeKey";
import { recipeLibrary, type RecipeLibrary } from "../plans/recipes/recipeLibrary";
import {
  allergyConflicts,
  estimateGrams,
  formatAmount,
  inferScalingType,
  linkRecipeFoodIds,
  normalizeRecipeReply,
  parseQuantity,
  scaleIngredientQuantity,
  serveRecipe,
  type CachedRecipe,
  type StoredIngredient,
  type StoredRecipe,
  unitKind,
} from "../plans/recipes/scaleRecipe";
import { findPlanFoodByName, INDIAN_FOOD_DATABASE } from "../../../shared/plans/regionalDatabases";
import { coalesceLookup, type LookupCache } from "./cache";

/** Recipes don't go stale; the version in the key retires old ones. This only bounds what is kept. */
const RECIPE_CACHE_MS = 365 * DAY_MS;
/** One rating per address per recipe, kept this long. */
const RATING_DEDUP_MS = 30 * DAY_MS;

/** Where a recipe (or its translation) came from: counted, so the logs show how often the model is needed. */
type RecipeSource = "library" | "cache" | "model";

type Per100g = { calories: number; protein: number; carbs: number; fat: number };

export type ResolvedCatalogFood = {
  foodId: string;
  name: string;
  macrosPer100g: Per100g;
};

type RecipeService = {
  /**
   * The recipe for a plan meal. `beforeModelCall` runs before each model
   * request (for rate limiting); a recipe already written costs nothing.
   */
  recipe: (
    request: MealRecipeRequest,
    options?: { beforeModelCall?: () => void | Promise<void> }
  ) => Promise<MealRecipe>;
  batchPrep: (
    request: BatchPrepRequest,
    options?: { beforeModelCall?: () => void | Promise<void> }
  ) => Promise<BatchPrepTimeline>;
  cravingRecipe: (
    request: RecipeCravingRequest,
    options?: { beforeModelCall?: () => void | Promise<void>; allowModel?: boolean }
  ) => Promise<RecipeCatalogResponse>;
  importRecipeFromUrl: (
    request: RecipeImportUrlRequest,
    options?: { beforeModelCall?: () => void | Promise<void>; allowModel?: boolean }
  ) => Promise<RecipeCatalogResponse>;
  rateRecipe: (
    request: RecipeRateRequest,
    options?: { clientIp?: string }
  ) => Promise<RecipeRateResponse>;
};

/**
 * Plan meal recipes, written by the model as rarely as possible: from the
 * prebuilt library, else the shared cache, else the model (then cached for
 * everyone). See plans/recipes/recipeKey.ts for what one recipe is shared by.
 */
export function createRecipeService(deps: {
  ai: Ai;
  cache: LookupCache;
  library?: RecipeLibrary;
  resolveFood?: (query: string) => ResolvedCatalogFood | null;
  log?: (line: string) => void;
  /** Reads a linked recipe page; defaults to the SSRF-safe public fetcher. */
  fetchPage?: FetchRecipePage;
}): RecipeService {
  const { ai, cache, resolveFood, log } = deps;
  const fetchPage = deps.fetchPage ?? fetchRecipePageDefault;
  const library = deps.library ?? recipeLibrary();
  const counts = {
    recipe_library: 0,
    recipe_cache: 0,
    recipe_model: 0,
  };

  async function findRecipe(key: string): Promise<{ entry: CachedRecipe; source: RecipeSource } | null> {
    const prebuilt = library.recipe(key);
    if (prebuilt) return { entry: prebuilt, source: "library" };
    const cached = await cache.get<CachedRecipe>(key, RECIPE_CACHE_MS);
    return cached ? { entry: cached, source: "cache" } : null;
  }

  async function writeRecipe(
    request: MealRecipeRequest,
    meal: { foods: RecipeFood[]; diet: RecipeDiet; kitchen: KitchenToken[]; allergies: string[] },
    beforeModelCall?: () => void | Promise<void>
  ): Promise<CachedRecipe> {
    await beforeModelCall?.();
    const reply = await ai.json(
      mealRecipeUserPrompt({
        name: request.meal.name,
        mealType: request.meal.mealType,
        foods: meal.foods,
        diet: meal.diet,
        kitchen: meal.kitchen,
        allergies: meal.allergies,
      }),
      {
        systemInstruction: mealRecipeSystemPrompt(),
        timeoutMs: 45_000,
        schema: RECIPE_SCHEMA,
        maxOutputTokens: 4096,
      }
    );
    const recipe = normalizeRecipeReply(reply, meal.foods.length);
    if (!recipe) throw new ApiError("ai_unavailable", "Couldn't write a recipe for this meal");
    const linked = resolveFood ? linkRecipeFoodIds(recipe, (n) => resolveFood(n)?.foodId ?? null) : recipe;
    return { foods: meal.foods, recipe: linked };
  }

  async function resolveCatalogRecipe(opts: {
    id: string;
    cacheKey: string;
    fallbackTitle: string;
    rawText: string;
    source: RecipeCatalogSource;
    targetCalories?: number;
    maxBudgetInr?: number;
    allergies: readonly string[];
    allowModel: boolean;
    /** Why there is no recipe when the model is off for this user. Names Ripe Pro, so the app offers it. */
    proMessage: string;
    beforeModelCall?: () => void | Promise<void>;
    promptModel: () => Promise<unknown>;
  }): Promise<RecipeCatalogResponse> {
    const cached = await cache.get<RecipeCatalogResponse["recipe"]>(opts.cacheKey, RECIPE_CACHE_MS);
    if (cached) {
      const ratingState = await cache.get<RatingState>(`recipe-rating:${cached.id}`, RECIPE_CACHE_MS);
      return { recipe: mergeRating(cached, ratingState), generatedByModel: false };
    }

    const modelBox = { used: false };
    const recipe = await coalesceLookup(
      cache,
      opts.cacheKey,
      RECIPE_CACHE_MS,
      async () => {
        let raw: unknown = null;
        let failure: unknown = null;
        if (opts.allowModel) {
          try {
            await opts.beforeModelCall?.();
            raw = await opts.promptModel();
          } catch (error) {
            failure = error;
          }
        }
        const finalized = finalizeCatalogRecipe({
          id: opts.id,
          fallbackTitle: opts.fallbackTitle,
          raw,
          rawText: opts.rawText,
          source: opts.source,
          targetCalories: opts.targetCalories,
          maxBudgetInr: opts.maxBudgetInr,
          allergies: opts.allergies,
          resolveFood,
        });
        if (!finalized) throw catalogFailure({ failure, allowModel: opts.allowModel, proMessage: opts.proMessage });
        modelBox.used = finalized.usedModel;
        await cache.set(`recipe-catalog:${finalized.recipe.id}`, finalized.recipe);
        return finalized.recipe;
      },
      // Only cache AI-generated recipes under cacheKey so offline/error fallbacks never overwrite model lookups.
      () => modelBox.used,
    );
    return { recipe, generatedByModel: modelBox.used };
  }

  return {
    async recipe(request, { beforeModelCall } = {}) {
      const meal = {
        foods: recipeFoods(request.meal.foods),
        diet: recipeDiet(request.dietaryPreference),
        kitchen: recipeKitchen(request.appliances),
        allergies: recipeAllergies(request.allergies),
      };
      const baseKey = baseRecipeKey(meal.diet, meal.kitchen, meal.foods);
      const allergyKey = meal.allergies.length ? allergyRecipeKey(baseKey, meal.allergies) : null;

      // An allergy-safe recipe already written; else the shared one, if it has none of the allergies.
      let key = allergyKey;
      let found = allergyKey ? await findRecipe(allergyKey) : null;
      if (!found) {
        const base = await findRecipe(baseKey);
        if (base && (!allergyKey || allergyConflicts(base.entry.recipe, meal.allergies).length === 0)) {
          key = baseKey;
          found = base;
        } else {
          key = allergyKey ?? baseKey;
          const sourceBox: { value: RecipeSource } = { value: "cache" };
          const entry = await coalesceLookup(
            cache,
            key,
            RECIPE_CACHE_MS,
            async () => {
              const created = await writeRecipe(request, meal, beforeModelCall);
              sourceBox.value = "model";
              // Written without the allergens, it suits everyone else too: the first of its meal becomes the shared one.
              if (allergyKey && !base) await cache.set(baseKey, created);
              return created;
            },
          );
          found = { entry, source: sourceBox.value };
        }
      }
      counts[`recipe_${found.source}`]++;

      log?.(
        `[recipe] ${found.source} (served so far: ${Object.entries(counts)
          .filter(([, n]) => n > 0)
          .map(([k, n]) => `${k} ${n}`)
          .join(", ")})`
      );
      const served = serveRecipe(found.entry, meal.foods);
      if (request.meal.foods.length > 0 && request.meal.foods.every((f) => hasOwnCookSpec(f.name))) {
        const pressureCooker = request.appliances?.length
          ? request.appliances.includes("pressure_cooker")
          : true;
        const expected = mealMinutes(
          request.meal.foods.map((f) => foodMinutes({ name: f.name, category: "grain" }, pressureCooker)),
        );
        const prepMinutes = Math.min(served.prepMinutes, expected.total);
        return { ...served, prepMinutes, cookMinutes: expected.total - prepMinutes };
      }
      return served;
    },
    async batchPrep(request, { beforeModelCall } = {}) {
      const normalized = normalizeBatchPrepRequest(request);
      if (normalized.meals.length === 0) {
        throw new ApiError("bad_request", "No cooked meals supplied for batch prep");
      }
      const key = batchPrepCacheKey(normalized);
      return coalesceLookup(cache, key, RECIPE_CACHE_MS, async () => {
        await beforeModelCall?.();
        const reply = await ai.json(
          batchPrepPrompt({
            meals: normalized.meals,
            diet: normalized.diet,
            kitchen: normalized.kitchen,
          }),
          { timeoutMs: 45_000, schema: BATCH_PREP_SCHEMA, maxOutputTokens: 4096 }
        );
        const timeline = normalizeBatchPrepReply(reply);
        if (!timeline) throw new ApiError("ai_unavailable", "Couldn't synthesize a Sunday batch-prep timeline");
        return timeline;
      });
    },
    async cravingRecipe(request, { beforeModelCall, allowModel = true } = {}) {
      const prompt = request.prompt.trim().replace(/\s+/g, " ").slice(0, 240);
      if (!prompt) throw new ApiError("bad_request", "Enter a craving or dish prompt");
      const diet = recipeDiet(request.dietaryPreference);
      const prefKey = request.dietaryPreference ?? "none";
      const kitchen = recipeKitchen(request.appliances);
      const allergies = recipeAllergies(request.allergies ?? []);
      const targetCalories = request.targetCalories && request.targetCalories > 0
        ? Math.round(request.targetCalories)
        : undefined;
      const calBucket = targetCalories ? Math.round(targetCalories / 25) * 25 : 0;
      const budget = request.maxBudgetInr ? Math.round(request.maxBudgetInr) : 0;
      const mealType = request.mealType ?? "";
      return resolveCatalogRecipe({
        id: catalogRecipeId("crv", `${prefKey}:${calBucket}:${mealType}:${prompt.toLowerCase()}`),
        // v3: free-form diet rule preserves meat/fish for non-veg and separates veg/eggetarian cache keys.
        cacheKey: `craving:v3:${prefKey}:${calBucket}:${mealType}:${budget}:${allergies.join(",")}:${kitchen.join(",")}:${prompt.toLowerCase()}`,
        fallbackTitle: titleWords(prompt),
        rawText: prompt,
        source: "craving_generated",
        targetCalories,
        maxBudgetInr: request.maxBudgetInr,
        allergies,
        allowModel,
        proMessage: "Recipes for a dish you type are part of Ripe Pro.",
        beforeModelCall,
        promptModel: () =>
          ai.json(
            cravingRecipePrompt({
              prompt,
              mealType: request.mealType,
              targetCalories,
              maxBudgetInr: request.maxBudgetInr,
              diet,
              dietaryPreference: request.dietaryPreference,
              kitchen,
              allergies,
            }),
            { timeoutMs: 45_000, schema: CRAVING_RECIPE_SCHEMA, maxOutputTokens: 4096 },
          ),
      });
    },
    async importRecipeFromUrl(request, { beforeModelCall, allowModel = true } = {}) {
      const sourceUrl = request.url?.trim();
      let rawText = request.rawText?.trim() ?? "";
      if (sourceUrl) {
        assertSafeHttpUrl(sourceUrl);
        if (!rawText) {
          rawText = await fetchPublicRecipeSnippet(sourceUrl, fetchPage);
        }
      }
      if (!rawText) {
        throw new ApiError(
          "bad_request",
          "Could not extract public recipe text from that URL; paste the caption or ingredients instead.",
        );
      }
      const diet = recipeDiet(request.dietaryPreference);
      const prefKey = request.dietaryPreference ?? "none";
      const allergies = recipeAllergies(request.allergies ?? []);
      const targetCalories = request.targetCalories && request.targetCalories > 0
        ? Math.round(request.targetCalories)
        : undefined;
      const id = catalogRecipeId("imp", `${sourceUrl ?? ""}|${rawText.slice(0, 300)}`);
      return resolveCatalogRecipe({
        id,
        cacheKey: `import:v3:${prefKey}:${targetCalories ?? 0}:${id}`,
        fallbackTitle: extractTitleFromText(rawText, sourceUrl),
        rawText,
        source: "imported",
        targetCalories,
        allergies,
        allowModel,
        proMessage: "Reading a recipe from a link is part of Ripe Pro. Paste the ingredients, one per line, to read them without it.",
        beforeModelCall,
        promptModel: () =>
          ai.json(
            importRecipeTextPrompt({
              rawText,
              sourceUrl,
              targetCalories,
              diet,
              dietaryPreference: request.dietaryPreference,
              allergies,
            }),
            { timeoutMs: 45_000, schema: CRAVING_OR_IMPORT_RECIPE_SCHEMA, maxOutputTokens: 4096 },
          ),
      });
    },
    async rateRecipe(request, { clientIp } = {}) {
      const recipeId = request.recipeId.trim();
      if (!recipeId) throw new ApiError("bad_request", "recipeId is required");
      const rating = Math.max(1, Math.min(5, Math.round(request.rating * 2) / 2));
      const ratingKey = `recipe-rating:${recipeId}`;
      // One rating per client address per recipe, so a single address can't
      // drive the average or promote a recipe alone. "unknown" (no socket,
      // e.g. tests) keeps the legacy behaviour; per-install ids would replace
      // the address when they exist.
      const dedupeByIp = clientIp && clientIp !== "unknown";
      const seenKey = `recipe-rating-seen:${clientIp}:${recipeId}`;
      const currentState = async () => {
        const state = (await cache.get<RatingState>(ratingKey, RECIPE_CACHE_MS)) ?? { sum: 0, count: 0, source: "imported" as RecipeCatalogSource };
        return {
          recipeId,
          averageRating: state.count > 0 ? Math.round((state.sum / state.count) * 100) / 100 : 0,
          ratingCount: state.count,
          source: state.source,
        };
      };
      if (dedupeByIp && (await cache.get(seenKey, RATING_DEDUP_MS))) return currentState();
      const prev = (await cache.get<RatingState>(ratingKey, RECIPE_CACHE_MS)) ?? { sum: 0, count: 0, source: "imported" as RecipeCatalogSource };
      const count = prev.count + 1;
      const sum = Math.round((prev.sum + rating) * 100) / 100;
      const averageRating = Math.round((sum / count) * 100) / 100;
      const existing = await cache.get<RecipeCatalogResponse["recipe"]>(`recipe-catalog:${recipeId}`, RECIPE_CACHE_MS);
      const baseSource: RecipeCatalogSource = existing?.source ?? prev.source;
      const source: RecipeCatalogSource = count >= 3 && averageRating >= 4.0 ? "community_verified" : baseSource;
      await cache.set(ratingKey, { sum, count, source });
      if (dedupeByIp) await cache.set(seenKey, true);
      if (existing) {
        await cache.set(`recipe-catalog:${recipeId}`, { ...existing, source, averageRating, ratingCount: count });
      }
      return { recipeId, averageRating, ratingCount: count, source };
    },
  };
}

function normalizeBatchPrepRequest(request: BatchPrepRequest) {
  const meals = request.meals
    .slice(0, 6)
    .map((m) => ({
      name: m.name.trim().replace(/\s+/g, " ").slice(0, 120),
      mealType: m.mealType,
      days: Math.max(1, Math.min(7, Math.round(m.days))),
      foods: recipeFoods(m.foods),
    }))
    .filter((m) => m.name.length > 0 && m.foods.length > 0)
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return {
    meals,
    diet: recipeDiet(request.dietaryPreference),
    kitchen: recipeKitchen(request.appliances),
  };
}

function batchPrepCacheKey(normalized: ReturnType<typeof normalizeBatchPrepRequest>): string {
  const signature = normalized.meals
    .map((m) => `${m.name.toLowerCase()}#${m.days}:${m.foods.map((f) => f.name).join(",")}`)
    .join("|");
  return `batchprep:${normalized.diet}:${normalized.kitchen.join(",") || "none"}:${signature}`;
}

export function normalizeBatchPrepReply(reply: unknown): BatchPrepTimeline | null {
  if (!reply || typeof reply !== "object") return null;
  const r = reply as Record<string, unknown>;
  if (!Array.isArray(r.steps)) return null;
  const steps: BatchPrepStep[] = r.steps
    .map((raw): BatchPrepStep | null => {
      if (!raw || typeof raw !== "object") return null;
      const s = raw as Record<string, unknown>;
      const title = typeof s.title === "string" ? s.title.trim().slice(0, 140) : "";
      const detail = typeof s.detail === "string" ? s.detail.trim().slice(0, 400) : "";
      const windowLabel = typeof s.windowLabel === "string" ? s.windowLabel.trim().slice(0, 40) : "";
      if (!title || !detail) return null;
      const startMinute = Math.max(0, Math.min(180, Math.round(Number(s.startMinute) || 0)));
      const endMinute = Math.max(startMinute, Math.min(180, Math.round(Number(s.endMinute) || startMinute + 10)));
      const station = typeof s.station === "string" ? s.station.trim().slice(0, 60) : undefined;
      return {
        windowLabel: windowLabel || `${startMinute}–${endMinute} min`,
        startMinute,
        endMinute,
        title,
        detail,
        ...(station ? { station } : {}),
      };
    })
    .filter((s): s is BatchPrepStep => s !== null)
    .slice(0, 10);
  if (steps.length === 0) return null;
  const totalMinutes = Math.max(
    15,
    Math.min(
      180,
      Math.round(Number(r.totalMinutes) || steps[steps.length - 1].endMinute || 60),
    ),
  );
  const summary =
    typeof r.summary === "string" && r.summary.trim()
      ? r.summary.trim().slice(0, 260)
      : `${totalMinutes} min batch prep`;
  const storageTips = Array.isArray(r.storageTips)
    ? r.storageTips
        .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
        .map((t) => t.trim().slice(0, 200))
        .slice(0, 4)
    : [];
  return { totalMinutes, summary, steps, storageTips, generatedByModel: true };
}

type RatingState = { sum: number; count: number; source: RecipeCatalogSource };

function mergeRating(
  recipe: RecipeCatalogResponse["recipe"],
  rating: RatingState | null,
): RecipeCatalogResponse["recipe"] {
  if (!rating || rating.count <= 0) return recipe;
  const averageRating = Math.round((rating.sum / rating.count) * 100) / 100;
  return {
    ...recipe,
    averageRating,
    ratingCount: rating.count,
    source: rating.count >= 3 && averageRating >= 4.0 ? "community_verified" : recipe.source,
  };
}

function catalogRecipeId(prefix: string, seed: string): string {
  return `${prefix}_${fnv1a32(seed).toString(36)}`;
}

function titleWords(text: string): string {
  const words = text
    .replace(/\b(under|with|for|rs|inr)\s*₹?\d+\b/gi, "")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6);
  return words.length > 0 ? titleCase(words.join(" ")) : "Home-Style Recipe";
}

function extractTitleFromText(rawText: string, sourceUrl?: string): string {
  const firstLine = rawText.split(/\r?\n/).find((l) => l.trim().length > 2)?.trim();
  if (firstLine && firstLine.length <= 80 && !/^(\d|[-•*])/.test(firstLine)) {
    return titleWords(firstLine);
  }
  if (sourceUrl) {
    try {
      const slug = new URL(sourceUrl).pathname.split("/").filter(Boolean).pop()?.replace(/[-_]/g, " ");
      if (slug) return titleWords(slug);
    } catch {
      // Ignore malformed URL path.
    }
  }
  return titleWords(rawText.slice(0, 60));
}

function assertSafeHttpUrl(rawUrl: string): void {
  try {
    parsePublicUrl(rawUrl);
  } catch (err) {
    if (err instanceof UnsafeUrlError) throw new ApiError("bad_request", err.message);
    throw err;
  }
}

/** Fetches a page a user linked to; the default only reaches the public internet. */
export type FetchRecipePage = (url: string) => Promise<string>;

const fetchRecipePageDefault: FetchRecipePage = async (url) => (await fetchPublicPage(url)).body;

async function fetchPublicRecipeSnippet(url: string, fetchPage: FetchRecipePage): Promise<string> {
  const host = new URL(url).hostname.toLowerCase();
  if (host === "youtu.be" || host === "youtube.com" || host.endsWith(".youtube.com")) {
    try {
      const oembed = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`, {
        signal: AbortSignal.timeout(4000),
      });
      if (oembed.ok) {
        const data = (await oembed.json()) as { title?: string; author_name?: string };
        if (data.title) return `${data.title}${data.author_name ? ` by ${data.author_name}` : ""}`;
      }
    } catch {
      // Fall through to clean GET.
    }
  }
  let html: string;
  try {
    html = await fetchPage(url);
  } catch (err) {
    // A redirect or DNS answer pointing inside our network is the user's URL being unsafe, not a fetch hiccup.
    if (err instanceof UnsafeUrlError) throw new ApiError("bad_request", err.message);
    return "";
  }
  const title = /<title[^>]*>([^<]+)<\/title>/i.exec(html)?.[1]?.trim() ?? "";
  const metaDesc =
    /<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]+content=["']([^"']+)["']/i.exec(html)?.[1]?.trim() ?? "";
  const bodyText = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 2500);
  return [title, metaDesc, bodyText].filter(Boolean).join("\n");
}

function parseLinesToIngredients(rawText: string) {
  const lines = rawText
    .split(/\r?\n|,/)
    // List markers only ("-", "•", "1.", "2)"): a leading number is usually the amount.
    .map((l) => l.trim().replace(/^(?:[-•*]|\d+[.)])\s+/, "").trim())
    .filter((l) => l.length >= 2 && l.length <= 90)
    .slice(0, 12);

  const parsed = lines
    .map((line) => {
      const m = /^(\d+\s+\d+\/\d+|\d+\/\d+|\d*\s*[¼½¾⅓⅔]|\d+(?:\.\d+)?)\s*(g|gm|gms|gram|grams|ml|tsp|tbsp|cup|cups|piece|pieces|roti|rotis|egg|eggs)?\s+(?:of\s+)?(.+)$/i.exec(line);
      if (!m) return null;
      const qty = parseQuantity(m[1]) ?? 1;
      const unit = m[2] ? m[2].toLowerCase() : "g";
      const name = m[3].trim();
      return {
        name,
        quantity: qty,
        unit,
        gramsEstimate: estimateGrams(qty, unit),
        scalingType: inferScalingType(name, unitKind(unit), unit),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null && x.name.length > 0);
  return parsed;
}

/** Rupees per 100 g: the food table's price when it knows the food, else a rough price by kind. */
export function estimateIngredientCostPer100g(name: string, scalingType?: RecipeScalingType): number {
  const exact = findPlanFoodByName(name, { labels: true });
  if (exact) return exact.costPer100g;
  const lower = name.toLowerCase();
  const partial = INDIAN_FOOD_DATABASE.find((f) => {
    const fn = f.name.toLowerCase();
    return fn.includes(lower) || lower.includes(f.label.toLowerCase());
  });
  if (partial) return partial.costPer100g;
  if (/\b(whey|isolate)\b/.test(lower)) return 220;
  if (/\b(paneer|cheese|almonds?|cashews?|walnuts?)\b/.test(lower)) return 45;
  if (/\b(chicken|fish|mutton|prawn)\b/.test(lower)) return 30;
  if (/\b(tofu|egg)\b/.test(lower)) return 18;
  if (/\b(ghee|butter|oil)\b/.test(lower) || scalingType === "sublinear") return 28;
  if (/\b(dal|lentil|chana|rajma|soya)\b/.test(lower)) return 14;
  return 7;
}

function scaleWorkingItems(
  items: WorkingIng[],
  factor: number,
  shouldScale: (item: WorkingIng) => boolean,
): WorkingIng[] {
  return items.map((x) => {
    if (!shouldScale(x)) return x;
    const scaledGrams = Math.max(5, Math.round(x.grams * factor));
    const ratio = scaledGrams / Math.max(1, x.grams);
    return {
      ...x,
      grams: scaledGrams,
      ing: {
        ...x.ing,
        quantity:
          x.ing.quantity === null
            ? null
            : scaleIngredientQuantity(x.ing.quantity, ratio, x.ing.scalingType ?? "linear"),
      },
    };
  });
}

type WorkingIng = {
  ing: StoredIngredient;
  grams: number;
  kcalPer100: number;
  proteinPer100: number;
  carbsPer100: number;
  fatPer100: number;
};

/** Per-100 g macros assumed for an ingredient no food table knows: a generic cooked dish, or a fat. */
const UNKNOWN_FOOD_PER_100G: Per100g = { calories: 140, protein: 8, carbs: 16, fat: 4 };
const UNKNOWN_FAT_PER_100G: Per100g = { calories: 300, protein: 8, carbs: 16, fat: 20 };

function newIngredient(name: string, quantity: number | null, unit: string, scalingType?: RecipeScalingType): StoredIngredient {
  return { name, quantity, unit, kind: unitKind(unit), food: null, allergens: [], ...(scalingType ? { scalingType } : {}) };
}

function finalizeCatalogRecipe(input: {
  id: string;
  fallbackTitle: string;
  raw: unknown;
  rawText: string;
  source: RecipeCatalogSource;
  targetCalories?: number;
  maxBudgetInr?: number;
  allergies: readonly string[];
  resolveFood?: (query: string) => ResolvedCatalogFood | null;
}): { recipe: RecipeCatalogResponse["recipe"]; usedModel: boolean } | null {
  const normalized = input.raw ? normalizeRecipeReply(input.raw, 0) : null;
  const rawObj = input.raw && typeof input.raw === "object" ? (input.raw as Record<string, unknown>) : {};
  const title =
    typeof rawObj.name === "string" && rawObj.name.trim()
      ? rawObj.name.trim().slice(0, 100)
      : input.fallbackTitle;

  // Without the model only an import's own ingredient lines can be read; a craving is never guessed.
  const fallbackParsed = !normalized && input.source === "imported" ? parseLinesToIngredients(input.rawText) : [];

  /** The ingredient with its weight and per-100 g macros: the resolved food's, else `fallback`. */
  const workingIngredient = (ing: StoredIngredient, grams: number, fallback: Per100g): WorkingIng => {
    const hit = input.resolveFood?.(ing.name);
    const per100 = hit?.macrosPer100g ?? fallback;
    return {
      ing: hit ? { ...ing, foodId: ing.foodId ?? hit.foodId } : ing,
      grams,
      kcalPer100: per100.calories,
      proteinPer100: per100.protein,
      carbsPer100: per100.carbs,
      fatPer100: per100.fat,
    };
  };

  let items: WorkingIng[];
  let steps: string[];
  let tips: string[];
  const prepMinutes = normalized?.prepMinutes ?? 10;
  const cookMinutes = normalized?.cookMinutes ?? 15;
  const batchPrepNotes = normalized?.batchPrepNotes;

  let usedModel = false;
  if (normalized && normalized.ingredients.length > 0) {
    usedModel = true;
    // The same ingredients normalizeRecipeReply kept, so indexes line up.
    const rawArr = (Array.isArray(rawObj.ingredients) ? (rawObj.ingredients as unknown[]) : [])
      .filter((r) => typeof r === "string" ? r.trim() !== "" : typeof (r as { name?: unknown } | null)?.name === "string" && (r as { name: string }).name.trim() !== "")
      .map((r) => (typeof r === "string" ? {} : (r as Record<string, unknown>)));
    items = normalized.ingredients.map((ing, idx) => {
      const rawEst = Number(rawArr[idx]?.gramsEstimate);
      const grams = Number.isFinite(rawEst) && rawEst > 0 ? rawEst : estimateGrams(ing.quantity, ing.unit);
      const estimated = modelPer100g(rawArr[idx] ?? {}, grams);
      return workingIngredient(ing, grams, estimated ?? (ing.scalingType === "sublinear" ? UNKNOWN_FAT_PER_100G : UNKNOWN_FOOD_PER_100G));
    });
    steps = normalized.steps;
    tips = normalized.tips;
  } else if (fallbackParsed.length > 0) {
    items = fallbackParsed.map((p) =>
      workingIngredient(newIngredient(p.name, p.quantity, p.unit, p.scalingType), p.gramsEstimate, UNKNOWN_FOOD_PER_100G)
    );
    steps = [
      "Prep and measure every ingredient cleanly.",
      "Cook aromatics and spices on medium heat, add base ingredients until cooked through, and adjust seasoning.",
    ];
    tips = ["Confirm or swap any ingredient before logging."];
  } else {
    return null;
  }

  // Enforce ±5% targetCalories convergence by scaling linear/discrete base foods.
  if (input.targetCalories && input.targetCalories > 0) {
    const fixedKcal = items
      .filter((x) => x.ing.scalingType === "sublinear")
      .reduce((s, x) => s + (x.grams * x.kcalPer100) / 100, 0);
    const variableKcal = items
      .filter((x) => x.ing.scalingType !== "sublinear")
      .reduce((s, x) => s + (x.grams * x.kcalPer100) / 100, 0);
    if (variableKcal > 10) {
      const remainingTarget = Math.max(input.targetCalories * 0.5, input.targetCalories - fixedKcal);
      const rawFactor = Math.min(3.5, Math.max(0.35, remainingTarget / variableKcal));
      items = scaleWorkingItems(items, rawFactor, (x) => x.ing.scalingType !== "sublinear");
    }
  }

  const totalCostRaw = items.reduce(
    (sum, x) => sum + (x.grams / 100) * estimateIngredientCostPer100g(x.ing.name, x.ing.scalingType),
    0,
  );
  // If user supplied maxBudgetInr and cost exceeds budget, trim high-cost variable items down within -5% kcal tolerance.
  if (input.maxBudgetInr && input.maxBudgetInr > 0 && totalCostRaw > input.maxBudgetInr) {
    const budgetFactor = Math.max(0.95, input.maxBudgetInr / totalCostRaw);
    items = scaleWorkingItems(
      items,
      budgetFactor,
      (x) => x.ing.scalingType !== "sublinear" && estimateIngredientCostPer100g(x.ing.name, x.ing.scalingType) >= 15,
    );
  }
  const estimatedCostInr = Math.max(
    1,
    Math.round(
      items.reduce((sum, x) => sum + (x.grams / 100) * estimateIngredientCostPer100g(x.ing.name, x.ing.scalingType), 0),
    ),
  );

  const stored: StoredRecipe = {
    prepMinutes,
    cookMinutes,
    ingredients: items.map((x) => x.ing),
    steps,
    tips,
    batchPrepNotes,
    source: input.source,
  };
  const conflicts = allergyConflicts(stored, input.allergies);
  const budgetNote =
    input.maxBudgetInr && estimatedCostInr > input.maxBudgetInr
      ? [`Estimated ~₹${estimatedCostInr} vs ₹${Math.round(input.maxBudgetInr)} budget — swap paneer/tofu for soya or dal to reduce cost.`]
      : [];
  const finalTips = [
    ...(conflicts.length > 0 ? [`Contains allergens matching profile (${conflicts.join(", ")}). Swap before cooking.`] : []),
    ...budgetNote,
    ...tips,
  ];

  let totalKcal = 0;
  let protein = 0;
  let carbs = 0;
  let fat = 0;
  const ingredients: MealRecipeIngredient[] = items.map((x) => {
    const f = x.grams / 100;
    totalKcal += x.kcalPer100 * f;
    protein += x.proteinPer100 * f;
    carbs += x.carbsPer100 * f;
    fat += x.fatPer100 * f;
    return {
      name: x.ing.name,
      amount: formatAmount(x.ing.quantity, x.ing.unit, x.ing.kind),
      ...(x.ing.foodId ? { foodId: x.ing.foodId } : {}),
      ...(x.ing.scalingType ? { scalingType: x.ing.scalingType } : {}),
      ...(x.ing.householdUnit ? { householdUnit: x.ing.householdUnit } : {}),
    };
  });

  const nutrition: { calories: number; macros: MacroNutrients } = {
    calories: Math.round(totalKcal),
    macros: {
      protein: round1(protein),
      carbs: round1(carbs),
      fat: round1(fat),
    },
  };

  return {
    recipe: {
      id: input.id,
      name: title,
      prepMinutes,
      cookMinutes,
      ingredients,
      steps,
      tips: finalTips.slice(0, 3),
      ...(batchPrepNotes ? { batchPrepNotes } : {}),
      source: input.source,
      nutrition,
      averageRating: 0,
      ratingCount: 0,
      estimatedCostInr,
      ...(input.source === "craving_generated" ? usualDish(rawObj, nutrition.calories) : {}),
    },
    usedModel,
  };
}

/**
 * Why there is no recipe: the model's own error, the model being off for this
 * user, or a reply with no ingredients (the text named no food).
 */
function catalogFailure(input: { failure: unknown; allowModel: boolean; proMessage: string }): ApiError {
  if (input.failure instanceof ApiError) return input.failure;
  if (input.failure) return new ApiError("ai_unavailable", "Couldn't write that recipe right now");
  if (!input.allowModel) return new ApiError("forbidden", input.proMessage);
  return new ApiError("not_food", "That doesn't look like a dish. Try its name, like poha or rajma chawal.");
}

/** Most energy 100 g of any food can hold (pure fat is ~900 kcal). */
const MAX_KCAL_PER_100G = 950;

/**
 * The model's nutrition for one ingredient at `grams`, per 100 g. Null when it
 * gave none, or numbers no food could have.
 */
export function modelPer100g(raw: Record<string, unknown>, grams: number): Per100g | null {
  if (!(grams > 0)) return null;
  const read = (key: string) => {
    const value = Number(raw[key]);
    return Number.isFinite(value) && value >= 0 ? value : null;
  };
  const protein = read("protein");
  const carbs = read("carbs");
  const fat = read("fat");
  if (protein === null || carbs === null || fat === null) return null;
  if (protein + carbs + fat > grams) return null;
  const kcal = read("kcal") ?? protein * 4 + carbs * 4 + fat * 9;
  const k = 100 / grams;
  if (kcal * k > MAX_KCAL_PER_100G) return null;
  return { calories: round1(kcal * k), protein: round1(protein * k), carbs: round1(carbs * k), fat: round1(fat * k) };
}

/**
 * The craved dish as usually served, from the model's estimate. Kept only
 * when it is believable and more than the lighter version: otherwise there is
 * no "real thing" worth offering.
 */
export function usualDish(
  raw: Record<string, unknown>,
  lighterCalories: number,
): { usual?: { calories: number; serving: string } } {
  const calories = Number(raw.usualCalories);
  if (!Number.isFinite(calories) || calories < 50 || calories > 3000) return {};
  if (calories <= lighterCalories + 50) return {};
  const serving = typeof raw.usualServing === "string" && raw.usualServing.trim()
    ? raw.usualServing.trim().slice(0, 40)
    : "1 serving";
  return { usual: { calories: Math.round(calories / 10) * 10, serving } };
}
