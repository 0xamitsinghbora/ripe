import { eq } from "drizzle-orm";
import { dayRollover, type Profile } from "../../../shared/domain";
import { dayOf } from "../../../shared/math";
import buildNutritionInputs, { isSameActivity } from "../../../shared/nutrition/buildNutritionInputs";
import { computeEnergy } from "../../../shared/nutrition/computeNutritionTargets";
import { readCoachAnswer } from "../ai/coachAnswer";
import { tryCoachTemplate } from "../ai/coachTemplates";
import { coachSystemPrompt, coachUserPrompt } from "../ai/prompts";
import { COACH_ANSWER_SCHEMA } from "../ai/schemas";
import { userSyncState } from "../db/schema";
import { getPlanUpdate, getTrendWeight, type DayIntake } from "../nutrition/checkIn";
import { suggestMealSwapsAsync } from "../plans/planPool";
import { baseRecipeKey, recipeDiet, recipeFoods, recipeKitchen } from "../plans/recipes/recipeKey";
import { serveRecipe } from "../plans/recipes/scaleRecipe";
import { buildAppCta, getOrStartMcpTrial } from "./trial";
import { buildUpgradeOrSubscribedPayload, readTodayMacroSnapshot, sanitizeText } from "./toolHelpers";
import {
  hasScope,
  isProUser,
  McpToolSchemas,
  requireProOrUpgrade,
  scopeError,
  type McpToolContext,
  type McpToolDeps,
  type McpToolResult,
} from "./toolSchemas";

const COACH_SYSTEM = coachSystemPrompt();
const DEFAULT_COACH_PERSONA = {
  name: "Ripe Coach",
  title: "Nutrition & Training Coach",
  tone: "balanced" as const,
};

export async function handleSwapMeal(
  deps: McpToolDeps,
  ctx: McpToolContext,
  rawInput: unknown,
): Promise<McpToolResult> {
  if (!hasScope(ctx, "plans:read")) return scopeError("plans:read");
  const input = McpToolSchemas.swap_meal.parse(rawInput);
  // Allow deterministic meal swaps during the 21-day free companion trial ($0 LLM cost!).
  const trialAllowed =
    deps.config.accessMode === "trial_21d" &&
    (await getOrStartMcpTrial({ db: deps.db, userId: ctx.user.id, totalDays: deps.config.freeTrialDays })).active;
  if (!trialAllowed) {
    const blocked = await requireProOrUpgrade(
      deps,
      ctx,
      "swap_meal",
      "Deterministic meal swaps are part of Ripe Pro.",
    );
    if (blocked) return blocked;
  }
  const alternatives = await suggestMealSwapsAsync({
    locale: {
      countryCode: ctx.user.region,
      currencySymbol: input.currencySymbol ?? (input.isIndianRegion ? "₹" : "$"),
      isIndianRegion: input.isIndianRegion,
    },
    dietaryPreference: input.dietaryPreference,
    allergies: input.allergies,
    monthlyBudget: sanitizeText(input.monthlyBudget, 40),
    meal: {
      name: sanitizeText(input.mealName, 200),
      totalCalories: input.totalCalories,
      foods: input.foods.map((f) => ({
        name: sanitizeText(f.name, 120),
        grams: f.grams,
        macros: { protein: f.protein, carbs: f.carbs, fat: f.fat },
      })),
    },
    slotIndex: input.slotIndex,
    mealsPerDay: input.mealsPerDay,
    preference: input.preference,
  });
  return { data: { alternatives, ripeApp: buildAppCta(deps.config, "plan", { sourceHost: ctx.sourceHost }) } };
}

export async function handleRecalibration(
  deps: McpToolDeps,
  ctx: McpToolContext,
  rawInput: unknown,
): Promise<McpToolResult> {
  if (!hasScope(ctx, "nutrition:read")) return scopeError("nutrition:read");
  const input = McpToolSchemas.get_nutrition_recalibration.parse(rawInput);
  const blocked = await requireProOrUpgrade(
    deps,
    ctx,
    "nutrition_recalibration",
    "Adaptive TDEE and body recalibration are part of Ripe Pro.",
    input.returnTo,
  );
  if (blocked) return blocked;
  const rows = await deps.db
    .select()
    .from(userSyncState)
    .where(eq(userSyncState.userId, ctx.user.id))
    .limit(1);
  const synced = rows.at(0);
  if (!synced?.profile || typeof synced.profile !== "object") {
    return { data: { ready: false, reason: "Open the Ripe mobile app and sync your profile first." } };
  }
  const profile = synced.profile as Profile;
  const mealLogs = synced.mealLogs as { meals?: unknown[] } | null | undefined;
  const meals = Array.isArray(mealLogs?.meals) ? mealLogs.meals : [];
  const weighIns = Array.isArray(synced.bodyweightLogs)
    ? (synced.bodyweightLogs as { at?: unknown; kg?: unknown }[]).filter(
        (w): w is { at: number; kg: number } =>
          typeof w.at === "number" && typeof w.kg === "number",
      )
    : [];
  const now = Date.now();
  const rollover = dayRollover(profile.data);
  const days = new Map<number, number>();
  for (const raw of meals) {
    if (!raw || typeof raw !== "object") continue;
    const m = raw as { status?: string; estimated?: boolean; createdAt?: number; totalMacros?: { calories?: number } };
    if (m.status !== "done" || m.estimated === true || !m.totalMacros || typeof m.createdAt !== "number") continue;
    const d = dayOf(m.createdAt, rollover);
    days.set(d, (days.get(d) ?? 0) + (m.totalMacros.calories ?? 0));
  }
  const intake: DayIntake[] = [...days].map(([day, kcal]) => ({ day, kcal }));
  const planUpdate = getPlanUpdate({ profile, weighIns, intake, now });
  const data = profile.data;
  const burn = data
    ? {
        kcal: Math.round(computeEnergy(buildNutritionInputs(data)).maintenance),
        isMeasured: data.energyFactor !== undefined && isSameActivity(data.energyFactor, data),
      }
    : null;
  return {
    data: {
      ready: true,
      lastSyncedAt: synced.updatedAt.toISOString(),
      trendWeight: getTrendWeight(weighIns, now, rollover),
      burn,
      planUpdate: planUpdate ?? null,
    },
  };
}

export async function handleAskCoach(
  deps: McpToolDeps,
  ctx: McpToolContext,
  rawInput: unknown,
): Promise<McpToolResult> {
  if (!hasScope(ctx, "nutrition:read")) return scopeError("nutrition:read");
  const input = McpToolSchemas.ask_ripe_coach.parse(rawInput);
  const blocked = await requireProOrUpgrade(
    deps,
    ctx,
    "ai_coach",
    "AI coaching answers grounded in your Ripe history require Ripe Pro.",
    input.returnTo,
  );
  if (blocked) return blocked;
  const question = sanitizeText(input.question, 500);
  const snapshot = await readTodayMacroSnapshot({ db: deps.db, userId: ctx.user.id, includeTrends: false });
  const nowDate = new Date();
  const coachContext = {
    now: {
      time: nowDate.toISOString().slice(11, 16),
      weekday: nowDate.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }),
    },
    profile: { sex: "male" as const, country: ctx.user.region },
    ...(snapshot.targets
      ? {
          targets: {
            kcal: snapshot.targets.calories ?? 0,
            proteinG: snapshot.targets.protein ?? 0,
            carbsG: snapshot.targets.carbs ?? 0,
            fatG: snapshot.targets.fat ?? 0,
          },
        }
      : {}),
    today: {
      eaten: {
        kcal: snapshot.consumedToday.calories,
        proteinG: snapshot.consumedToday.protein,
        carbsG: snapshot.consumedToday.carbs,
        fatG: snapshot.consumedToday.fat,
      },
      logged: [],
    },
  };
  const template = tryCoachTemplate({ question, persona: DEFAULT_COACH_PERSONA, context: coachContext });
  if (template) {
    return { data: { answer: template, generatedByModel: false } };
  }
  await deps.beforeAiCallForUser(ctx.user, "mcp:ask_ripe_coach");
  const raw = await deps.ai.json(
    coachUserPrompt({ question, history: [], persona: DEFAULT_COACH_PERSONA, context: coachContext }),
    {
      systemInstruction: COACH_SYSTEM,
      schema: COACH_ANSWER_SCHEMA,
      maxOutputTokens: 1024,
    },
  );
  const reply = readCoachAnswer(raw, question);
  return {
    data: {
      answer: reply?.answer ?? "Could not generate an answer right now. Please try again.",
      generatedByModel: true,
    },
  };
}

export async function handleMealRecipe(
  deps: McpToolDeps,
  ctx: McpToolContext,
  rawInput: unknown,
): Promise<McpToolResult> {
  if (!hasScope(ctx, "plans:read")) return scopeError("plans:read");
  const input = McpToolSchemas.get_meal_recipe.parse(rawInput);
  const isPaid = await isProUser(deps, ctx.user.id);
  const cleanedFoods = input.foods.map((f) => ({ name: sanitizeText(f.name, 120), grams: f.grams }));
  if (!isPaid) {
    const key = baseRecipeKey(recipeDiet(input.dietaryPreference), recipeKitchen(), recipeFoods(cleanedFoods));
    const libraryHit = deps.recipeLibrary?.recipe(key);
    if (libraryHit) {
      return { data: { recipe: serveRecipe(libraryHit, cleanedFoods), source: "library" } };
    }
    const payload = await buildUpgradeOrSubscribedPayload({
      db: deps.db,
      valkey: deps.valkey,
      user: ctx.user,
      feature: "custom_ai_recipes",
      message: "This recipe isn't in the free prebuilt library. Upgrade to Ripe Pro to generate custom recipes.",
      hasCheckoutScope: hasScope(ctx, "billing:checkout"),
      returnTo: input.returnTo,
      config: deps.config,
      billing: deps.billing,
      billingFetch: deps.billingFetch,
    });
    return { data: payload };
  }
  const recipe = await deps.recipes.recipe(
    {
      meal: { name: sanitizeText(input.mealName, 200), foods: cleanedFoods },
      dietaryPreference: input.dietaryPreference,
      allergies: input.allergies,
    },
    { beforeModelCall: () => deps.beforeAiCallForUser(ctx.user, "mcp:get_meal_recipe") },
  );
  return { data: { recipe } };
}

export async function handleUpgradeCheckout(
  deps: McpToolDeps,
  ctx: McpToolContext,
  rawInput: unknown,
): Promise<McpToolResult> {
  if (!hasScope(ctx, "billing:checkout")) return scopeError("billing:checkout");
  const input = McpToolSchemas.get_upgrade_checkout.parse(rawInput);
  const payload = await buildUpgradeOrSubscribedPayload({
    db: deps.db,
    valkey: deps.valkey,
    user: ctx.user,
    feature: "ripe_pro",
    message:
      "Upgrade to Ripe Pro via secure web checkout to unlock unlimited logging, swaps, recalibration, and AI coaching across your assistant and mobile app.",
    hasCheckoutScope: true,
    returnTo: input.returnTo,
    config: deps.config,
    billing: deps.billing,
    billingFetch: deps.billingFetch,
  });
  if ("checkoutUrl" in payload && payload.checkoutUrl) {
    deps.analytics?.capture(ctx.user.id, "mcp_checkout_created", {
      provider: payload.provider,
      sku_id: payload.skuId,
      source_host: ctx.sourceHost,
    });
  }
  return { data: { ...payload, ripeApp: buildAppCta(deps.config, "upgrade", { sourceHost: ctx.sourceHost }) } };
}
