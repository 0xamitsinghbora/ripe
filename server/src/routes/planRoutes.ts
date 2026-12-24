/**
 * Deterministic meal/workout planning, recipe generation/import/rating, and
 * dietary constraint parser routes.
 */
import type { Hono } from "hono";
import type {
  BatchPrepResponse,
  MealPlanResponse,
  MealRecipeResponse,
  MealSwapResponse,
  ParsePlanConstraintsResponse,
  RecipeCatalogResponse,
  RecipeImportResponse,
  RecipeRateResponse,
  WorkoutPlanResponse,
} from "../../../shared/api";
import { KITCHEN_APPLIANCES } from "../../../shared/domain";
import { fnv1a32, normalizeName } from "../../../shared/math";
import { parsePlanConstraintNote } from "../../../shared/planning";
import { planConstraintsPrompt } from "../ai/prompts";
import { PLAN_CONSTRAINTS_SCHEMA } from "../ai/schemas";
import { ApiError, readJson } from "../http";
import { getUserEntitlement } from "../services/entitlements";
import {
  checkMealPlanFeasibilityAsync,
  generateMealPlanAsync,
  suggestMealSwapsAsync,
} from "../plans/planPool";
import { generateWorkoutPlan } from "../plans/workoutPlan";
import { injectSavedRecipesIntoPlan } from "../plans/engine/savedRecipeInject";
import { coalesceLookup } from "../services/cache";
import { resolveOptionalUser } from "./authAndSync";
import type { AppRouteContext } from "./routeContext";
import {
  BatchPrepSchema,
  MealPlanSchema,
  MealRecipeSchema,
  MealSwapSchema,
  ParsePlanConstraintsSchema,
  RecipeCravingSchema,
  RecipeImportUrlSchema,
  RecipeRateSchema,
  WorkoutPlanSchema,
} from "./requestSchemas";

export function registerPlanRoutes(app: Hono, ctx: AppRouteContext) {
  const {
    db,
    ai,
    auth,
    cache,
    valkey,
    recipes,
    requestIp,
    requireAuth,
    beforeAiCall,
    planLimit,
    swapLimit,
    recipeRateLimit,
    aiResponseCacheMs: AI_RESPONSE_CACHE_MS,
  } = ctx;

  const planRateKey = async (c: Parameters<typeof requestIp>[0]) => {
    const user = await resolveOptionalUser(c, auth);
    return user ? `user:${user.id}` : `ip:${requestIp(c)}`;
  };

  // --- Plans ----------------------------------------------------------------

  app.post("/v1/plans/meal", async (c) => {
    await planLimit(await planRateKey(c));
    const options = await readJson(c, MealPlanSchema);
    const rawPlan = await generateMealPlanAsync(options);
    const plan = injectSavedRecipesIntoPlan(rawPlan, options);
    return c.json<MealPlanResponse>({ plan });
  });

  app.post("/v1/plans/meal/feasibility", async (c) => {
    await planLimit(await planRateKey(c));
    const options = await readJson(c, MealPlanSchema);
    return c.json(await checkMealPlanFeasibilityAsync(options));
  });

  // Rules-made, so generous limit: swapping is meant to be tapped freely, while capping bursts.
  app.post("/v1/plans/meal/swap", async (c) => {
    await swapLimit(await planRateKey(c));
    const request = await readJson(c, MealSwapSchema);
    return c.json<MealSwapResponse>({ alternatives: await suggestMealSwapsAsync(request) });
  });

  app.post("/v1/plans/meal/recipe", async (c) => {
    await requireAuth(c);
    const request = await readJson(c, MealRecipeSchema);
    const recipe = await recipes.recipe(request, {
      beforeModelCall: beforeAiCall(c),
    });
    return c.json<MealRecipeResponse>({ recipe });
  });

  app.post("/v1/plans/prep/batch", async (c) => {
    const user = await requireAuth(c);
    const request = await readJson(c, BatchPrepSchema);
    const entitlement = user ? await getUserEntitlement(db, valkey, user.id) : null;
    if (user && !entitlement?.isPaid) {
      throw new ApiError("forbidden", "Batch prep timelines require Ripe Pro.");
    }
    const timeline = await recipes.batchPrep(request, {
      beforeModelCall: beforeAiCall(c),
    });
    return c.json<BatchPrepResponse>({ timeline });
  });

  app.post("/v1/recipes/craving", async (c) => {
    const user = await requireAuth(c);
    const request = await readJson(c, RecipeCravingSchema);
    const entitlement = user ? await getUserEntitlement(db, valkey, user.id) : null;
    const allowModel = !(user && !entitlement?.isPaid);
    const result = await recipes.cravingRecipe(request, {
      allowModel,
      beforeModelCall: beforeAiCall(c),
    });
    return c.json<RecipeCatalogResponse>(result);
  });

  app.post("/v1/recipes/import-url", async (c) => {
    const user = await requireAuth(c);
    const request = await readJson(c, RecipeImportUrlSchema);
    const entitlement = user ? await getUserEntitlement(db, valkey, user.id) : null;
    const allowModel = !(user && !entitlement?.isPaid);
    const result = await recipes.importRecipeFromUrl(request, {
      allowModel,
      beforeModelCall: beforeAiCall(c),
    });
    return c.json<RecipeImportResponse>(result);
  });

  // Records a user rating and promotes to community_verified at >= 3 ratings averaging >= 4.0.
  app.post("/v1/recipes/rate", async (c) => {
    await requireAuth(c);
    const request = await readJson(c, RecipeRateSchema);
    const ip = requestIp(c);
    await recipeRateLimit(ip);
    const result = await recipes.rateRecipe(request, { clientIp: ip });
    return c.json<RecipeRateResponse>(result);
  });

  // Parses unstructured dietary/kitchen preference notes into solver constraints (deterministic-first).
  app.post("/v1/plans/constraints/parse", async (c) => {
    await requireAuth(c);
    const { note, isIndianRegion = true } = await readJson(c, ParsePlanConstraintsSchema);
    const deterministic = parsePlanConstraintNote(note, isIndianRegion);
    const hasDeterministicMatch =
      deterministic.avoidFoods.length > 0 ||
      (deterministic.meatFreeWeekdays?.length ?? 0) > 0 ||
      (deterministic.kitchenAppliances?.length ?? 0) > 0;
    if (hasDeterministicMatch) {
      return c.json<ParsePlanConstraintsResponse>(deterministic);
    }
    try {
      const cacheKey = `plan-constraints:${fnv1a32(normalizeName(note))}`;
      const cached = await coalesceLookup<ParsePlanConstraintsResponse | null>(
        cache,
        cacheKey,
        AI_RESPONSE_CACHE_MS,
        async () => {
          await beforeAiCall(c)();
          const parsed = await ai.json(planConstraintsPrompt(note), {
            schema: PLAN_CONSTRAINTS_SCHEMA,
            maxOutputTokens: 1024,
          });
          if (parsed && typeof parsed === "object") {
            const rec = parsed as Record<string, unknown>;
            const avoidFoods = Array.isArray(rec.avoidFoods)
              ? [...new Set(rec.avoidFoods.filter((v): v is string => typeof v === "string" && v.trim().length > 0).map((s) => s.trim().toLowerCase()))]
              : deterministic.avoidFoods;
            const meatFreeWeekdays = Array.isArray(rec.meatFreeWeekdays)
              ? rec.meatFreeWeekdays.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6)
              : deterministic.meatFreeWeekdays;
            const kitchenAppliances = Array.isArray(rec.kitchenAppliances)
              ? rec.kitchenAppliances.filter((a): a is typeof KITCHEN_APPLIANCES[number] =>
                  (KITCHEN_APPLIANCES as readonly string[]).includes(String(a))
                )
              : deterministic.kitchenAppliances;
            const summary = typeof rec.summary === "string" && rec.summary.trim() ? rec.summary.trim() : deterministic.summary;
            return {
              avoidFoods,
              ...(meatFreeWeekdays?.length ? { meatFreeWeekdays } : {}),
              ...(kitchenAppliances?.length ? { kitchenAppliances } : {}),
              summary,
              generatedByModel: true,
            };
          }
          return null;
        },
        (val) => val !== null,
      );
      if (cached) return c.json<ParsePlanConstraintsResponse>(cached);
    } catch {
      // Deterministic offline/keyword parser catches any outage.
    }
    return c.json<ParsePlanConstraintsResponse>(deterministic);
  });

  app.post("/v1/plans/workout", async (c) => {
    await planLimit(await planRateKey(c));
    const options = await readJson(c, WorkoutPlanSchema);
    const plan = generateWorkoutPlan(options);
    return c.json<WorkoutPlanResponse>({ plan });
  });

  /** Voice-first Gym Logger: deterministic-first, escalates to Gemini only when unparsed or ambiguous. */
}
