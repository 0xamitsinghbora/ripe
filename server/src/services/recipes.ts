import type {
  BatchPrepRequest,
  BatchPrepTimeline,
  MealRecipe,
  MealRecipeRequest,
  RecipeCatalogResponse,
  RecipeCatalogSource,
  RecipeCravingRequest,
  RecipeExtractionBasis,
  RecipeImportResponse,
  RecipeImportUrlRequest,
  RecipeRateRequest,
  RecipeRateResponse,
} from "../../../shared/api";
import { canonicalizeShareUrl, type SharePlatform } from "../../../shared/share/shareUrl";
import { extractJsonLdRecipe } from "./jsonLdRecipe";
import { fetchPublicSnippet } from "./publicContent";
import { youtubeWatchUrlForGemini } from "./videoMedia";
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
  linkRecipeFoodIds,
  normalizeRecipeReply,
  serveRecipe,
  type CachedRecipe,
} from "../plans/recipes/scaleRecipe";
import { coalesceLookup, type LookupCache } from "./cache";
import {
  RATING_DEDUP_MS,
  RECIPE_CACHE_MS,
  assertSafeHttpUrl,
  batchPrepCacheKey,
  catalogFailure,
  catalogRecipeId,
  estimateIngredientCostPer100g,
  extractTitleFromText,
  fetchRecipePageDefault,
  finalizeCatalogRecipe,
  mergeRating,
  modelPer100g,
  normalizeBatchPrepReply,
  normalizeBatchPrepRequest,
  titleWords,
  usualDish,
  type FetchRecipePage,
  type RatingState,
  type ResolvedCatalogFood,
} from "./recipeHelpers";
export {
  estimateIngredientCostPer100g,
  modelPer100g,
  normalizeBatchPrepReply,
  usualDish,
  type FetchRecipePage,
  type ResolvedCatalogFood,
};

/** Recipes don't go stale; the version in the key retires old ones. This only bounds what is kept. */
/** One rating per address per recipe, kept this long. */

/** Where a recipe (or its translation) came from: counted, so the logs show how often the model is needed. */
type RecipeSource = "library" | "cache" | "model";


export type RecipeService = {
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
  ) => Promise<RecipeImportResponse>;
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
        cacheKey: `craving:${prefKey}:${calBucket}:${mealType}:${budget}:${allergies.join(",")}:${kitchen.join(",")}:${prompt.toLowerCase()}`,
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
      const canon = sourceUrl ? canonicalizeShareUrl(sourceUrl) : null;
      if (sourceUrl && !canon) {
        assertSafeHttpUrl(sourceUrl);
      }
      const platform: SharePlatform = canon?.platform ?? "text";
      const canonicalUrl = canon?.canonicalUrl ?? sourceUrl;
      let rawText = request.rawText?.trim() ?? "";
      const youtubeWatchUrl =
        !rawText && canon
          ? youtubeWatchUrlForGemini(platform, canon.canonicalUrl, canon.canonicalId)
          : undefined;
      let sourceBasis: Exclude<RecipeExtractionBasis, "insufficient_text"> = youtubeWatchUrl
        ? "youtube_video"
        : "shared_caption";

      if (canonicalUrl && !rawText && !youtubeWatchUrl) {
        const fetched = await fetchPublicSnippet(canonicalUrl, platform, fetchPage);
        if (fetched.html) {
          const jsonLd = extractJsonLdRecipe(fetched.html);
          if (jsonLd) {
            rawText = jsonLd.rawText;
            sourceBasis = "json_ld";
          }
        }
        if (!rawText && fetched.text) {
          rawText = fetched.text;
          sourceBasis = fetched.basis === "youtube_metadata" ? "youtube_metadata" : "page_text";
        }
      }

      if (!rawText && !youtubeWatchUrl) {
        return {
          status: "needs_input",
          platform,
          canonicalUrl,
          sourceBasis: "insufficient_text",
          reason:
            platform === "instagram" || platform === "tiktok"
              ? "This post didn't expose public recipe text. Paste the caption here to save it."
              : "Couldn't read a recipe from that link. Paste the caption or ingredients here.",
          suggestedInputs: ["caption"],
        };
      }

      // Free deterministic path for JSON-LD pages (zero AI cost).
      if (sourceBasis === "json_ld") {
        const prefKey = request.dietaryPreference ?? "none";
        const allergies = recipeAllergies(request.allergies ?? []);
        const targetCalories = request.targetCalories && request.targetCalories > 0
          ? Math.round(request.targetCalories)
          : undefined;
        const id = catalogRecipeId("imp", `${canonicalUrl ?? ""}|${rawText.slice(0, 300)}`);
        const finalized = finalizeCatalogRecipe({
          id,
          fallbackTitle: extractTitleFromText(rawText, canonicalUrl),
          raw: null,
          rawText,
          source: "imported",
          targetCalories,
          allergies,
          resolveFood,
        });
        if (finalized) {
          await cache.set(`import:${prefKey}:${targetCalories ?? 0}:${id}`, finalized.recipe);
          return {
            recipe: finalized.recipe,
            generatedByModel: false,
            status: "ok",
            platform,
            canonicalUrl,
            sourceBasis: "json_ld",
          };
        }
      }

      const diet = recipeDiet(request.dietaryPreference);
      const prefKey = request.dietaryPreference ?? "none";
      const allergies = recipeAllergies(request.allergies ?? []);
      const targetCalories = request.targetCalories && request.targetCalories > 0
        ? Math.round(request.targetCalories)
        : undefined;
      const seed = canon && !request.rawText
        ? `url:${canon.platform}:${canon.canonicalId}`
        : `${canonicalUrl ?? ""}|${rawText.slice(0, 300)}`;
      const id = catalogRecipeId("imp", seed);
      const mediaPayload = youtubeWatchUrl
        ? {
            videoUrls: [youtubeWatchUrl],
            mediaResolution: "low" as const,
            timeoutMs: 120_000,
          }
        : {};

      const promptLabel =
        "(Watch this YouTube video — frames, on-screen text, and spoken audio. ONLY if it actually shows a recipe or cooking instructions, extract the 1-serving recipe and realistic gram estimates; otherwise return an empty ingredients array.)";

      let resolved: Awaited<ReturnType<typeof resolveCatalogRecipe>>;
      try {
        resolved = await resolveCatalogRecipe({
          id,
          cacheKey: `import:${prefKey}:${targetCalories ?? 0}:${id}`,
          fallbackTitle: extractTitleFromText(rawText || "Video recipe", canonicalUrl),
          rawText: rawText || "Video recipe",
          source: "imported",
          targetCalories,
          allergies,
          allowModel,
          proMessage: "Reading a recipe from a link or video is part of Ripe Pro. Paste the ingredients, one per line, to read them free.",
          beforeModelCall,
          promptModel: () =>
            ai.json(
              importRecipeTextPrompt({
                rawText: rawText || promptLabel,
                sourceUrl: canonicalUrl,
                targetCalories,
                diet,
                dietaryPreference: request.dietaryPreference,
                allergies,
              }),
              {
                timeoutMs: 45_000,
                schema: CRAVING_OR_IMPORT_RECIPE_SCHEMA,
                maxOutputTokens: 4096,
                thinking: "minimal",
                ...mediaPayload,
              },
            ),
        });
      } catch (err) {
        if (youtubeWatchUrl && err instanceof ApiError && err.code === "ai_unavailable") {
          return {
            status: "needs_input",
            platform,
            canonicalUrl,
            sourceBasis: "insufficient_text",
            reason:
              "Couldn't watch that YouTube link directly (it may be private, age-restricted, or blocked). Paste the ingredients here instead.",
            suggestedInputs: ["caption"],
          };
        }
        throw err;
      }
      return {
        ...resolved,
        status: "ok",
        platform,
        canonicalUrl,
        sourceBasis,
      };
    },
    async rateRecipe(request, { clientIp } = {}) {
      const recipeId = request.recipeId.trim();
      if (!recipeId) throw new ApiError("bad_request", "recipeId is required");
      const rating = Math.max(1, Math.min(5, Math.round(request.rating * 2) / 2));
      const ratingKey = `recipe-rating:${recipeId}`;
      // One rating per client address per recipe, so a single address can't
      // drive the average or promote a recipe alone. "unknown" (no socket,
      // e.g. tests) skips IP deduplication.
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

