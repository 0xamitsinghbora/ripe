import { getConnInfo } from "@hono/node-server/conninfo";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { logger } from "hono/logger";
import { z } from "zod";
import {
  CONTAINER_KINDS,
  FOOD_REPORT_ISSUES,
  VOICE_WORKOUT_SET_TYPES,
  type BarcodeResponse,
  type BatchPrepResponse,
  type CheckInNarrateResponse,
  type CoachAskResponse,
  type ParsePlanConstraintsResponse,
  type ParseWorkoutConstraintsResponse,
  type RecipeCatalogResponse,
  type RecipeRateResponse,
  type MealAnalysis,
  type MealPlanResponse,
  type MealRecipeResponse,
  type MealSwapResponse,
  type PersonalContext,
  type PhotoAnalysis,
  type ProductSwapsResponse,
  type VoiceWorkoutExercise,
  type VoiceWorkoutParseResponse,
  type VoiceWorkoutSet,
  type VoiceWorkoutSetType,
  type WorkoutPlanResponse,
} from "../../shared/api";
import { CHECK_IN_HOLD_REASONS, KITCHEN_APPLIANCES, LIFESTYLE_CONDITIONS, LEARNED_UNITS, TRAINING_FOCUSES, WEIGHT_UNITS, WORKOUT_EQUIPMENT, WORKOUT_INJURIES, type ProfileData, type WeightUnit } from "../../shared/domain";
import { DAY_MS, HOUR_MS, round1 } from "../../shared/math";
import { formatCheckInFallbackNarrative } from "../../shared/nutrition/checkInNarrative";
import { CULINARY_PREFERENCES, DIETARY_PREFERENCES } from "../../shared/plans";
import { MEAL_TIMES } from "../../shared/plans/regionalDatabases";
import { SUPPORTED_IMAGE_TYPES, type Ai, type SupportedImageType } from "./ai/model";
import { checkInNarrativePrompt, coachPrompt, planConstraintsPrompt, voiceWorkoutParsePrompt, workoutConstraintsPrompt } from "./ai/prompts";
import { CHECK_IN_NARRATIVE_SCHEMA, COACH_ANSWER_SCHEMA, PLAN_CONSTRAINTS_SCHEMA, VOICE_WORKOUT_SCHEMA, WORKOUT_CONSTRAINTS_SCHEMA } from "./ai/schemas";
import { parsePlanConstraintNote, parseVoiceWorkoutTranscript, parseWorkoutConstraintNote, resolveCanonicalExercise } from "../../shared/planning";
import { EXERCISE_LIBRARY } from "../../shared/planning/exerciseLibrary";
import { createAuth, type RipeAuth } from "./auth/auth";
import type { Db } from "./db/client";
import { foodReports, foodRequests, lookupCache, mealCorrections } from "./db/schema";
import { ApiError, errorHandler, readJson } from "./http";
import { generateMealPlan, suggestMealSwaps } from "./plans/mealPlan";
import type { RecipeLibrary } from "./plans/recipes/recipeLibrary";
import { generateWorkoutPlan } from "./plans/workoutPlan";
import { createSharedRateLimiter } from "./rateLimit";
import { registerAuthAndSyncRoutes, resolveOptionalUser } from "./routes/authAndSync";
import type { LookupCache } from "./services/cache";
import { checkAndConsumeAiQuota, getUserEntitlement, recordAiUsage } from "./services/entitlements";
import { suggestProductSwaps } from "./services/productSwaps";
import { createRecipeService, type FetchRecipePage } from "./services/recipes";
import { resolveClientIp, type TrustedProxy } from "./clientIp";
import type { FoodService } from "./services/foods";
import { MAX_PHOTO_BYTES, type PhotoStore } from "./services/photos";
import type { ValkeyClient } from "./services/valkey";

type AppDeps = {
  db: Db;
  ai: Ai;
  foods: FoodService;
  photos: PhotoStore;
  auth?: RipeAuth;
  valkey?: ValkeyClient | null;
  authRequired?: boolean;
  webhookSecrets?: {
    revenuecat?: string;
    stripe?: string;
    razorpay?: string;
  };
  /** Shared key-value cache; recipes are kept here so a meal is written once for everyone. */
  cache: LookupCache;
  /** Recipes written ahead of time for the plan engine's meals; checked before the cache. */
  recipeLibrary?: RecipeLibrary;
  /** Log each request. Off in tests. */
  logRequests?: boolean;
  /** Oldest app version allowed to run (semver); reported by /health. Empty: none. */
  minAppVersion?: string;
  /** Who may tell us the client's IP for rate limits; default: nobody (the socket address). */
  trustedProxy?: TrustedProxy;
  /** Reads recipe pages users link to; defaults to the SSRF-safe public fetcher. */
  fetchRecipePage?: FetchRecipePage;
};

// --- Request schemas -----------------------------------------------------------

/** The user's containers and remembered corrections; bounded so a request stays small. */
const PersonalSchema = z
  .object({
    containers: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(40),
          kind: z.enum(CONTAINER_KINDS),
          ml: z.number().positive().max(2000),
        })
      )
      .max(10)
      .optional(),
    renames: z
      .record(z.string().max(120), z.string().trim().min(1).max(120))
      .refine((r) => Object.keys(r).length <= 200)
      .optional(),
    portions: z
      .record(z.string().max(200), z.number().positive().max(1500))
      .refine((r) => Object.keys(r).length <= 300)
      .optional(),
    unitScale: z.partialRecord(z.enum(LEARNED_UNITS), z.number().min(0.5).max(2)).optional(),
  })
  .optional();

const TextSchema = z.object({ description: z.string().trim().min(1).max(2000), personal: PersonalSchema });
const CorrectionSchema = z.object({
  items: z
    .array(z.object({ name: z.string().min(1).max(200), grams: z.number().positive().max(5000) }))
    .max(50),
  correction: z.string().trim().min(1).max(1000),
  photoId: z.uuid().optional(),
  personal: PersonalSchema,
});
const LabelSchema = z.object({ label: z.string().trim().min(1).max(200), personal: PersonalSchema });
const AnalyzePhotoKeySchema = z.object({
  photoId: z.uuid(),
  personal: PersonalSchema,
  locale: z.string().regex(/^[a-z]{2}(?:-[A-Z]{2})?$/i).optional(),
});

const MacrosSchema = z.object({ protein: z.number(), fat: z.number(), carbs: z.number() });
const AllergiesSchema = z.array(z.string().max(60)).max(30);
const AppliancesSchema = z.array(z.enum(KITCHEN_APPLIANCES)).max(KITCHEN_APPLIANCES.length).optional();
const FoodGramItemSchema = z.object({ name: z.string().trim().min(1).max(200), grams: z.number().nonnegative().max(5000) });
// Profiles are owned by the app's domain types; the generators only read a
// few optional fields, each defensively, so the shape is not re-validated here.
const ProfileSchema = z.looseObject({}) as unknown as z.ZodType<ProfileData>;

const PlanPreferencesSchema = z.object({
  locale: z.object({
    countryCode: z.string().max(3).optional(),
    currencySymbol: z.string().min(1).max(8),
    isIndianRegion: z.boolean(),
  }),
  dietaryPreference: z.enum(DIETARY_PREFERENCES),
  culinaryPreference: z
    .enum(CULINARY_PREFERENCES)
    .optional(),
  allergies: AllergiesSchema,
  monthlyBudget: z.string().max(40),
  profile: ProfileSchema.optional(),
});

const MealPlanSchema = PlanPreferencesSchema.extend({
  mealsPerDay: z.number().int().min(1).max(8).optional(),
  targetCalories: z.number().min(800).max(8000).optional(),
  targetMacros: MacrosSchema.optional(),
  variant: z.number().int().min(0).max(1_000_000).optional(),
  mainDiet: PlanPreferencesSchema.shape.dietaryPreference.optional(),
  avoidFoods: z.array(z.string().trim().min(1).max(200)).max(100).optional(),
  fast: z.literal("fasting").optional(),
  days: z.union([z.literal(1), z.literal(7)]).optional(),
  month: z.number().int().min(1).max(12).optional(),
  foodPreferences: z.record(z.string(), z.number().min(-1).max(1)).optional(),
  bandit: z.looseObject({}).optional(),
  weekendBanking: z.boolean().optional(),
  ramzanMode: z.boolean().optional(),
  adaptationWeek: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).optional(),
});

const PlanFoodSchema = z.object({
  name: z.string().min(1).max(200),
  grams: z.number().nonnegative().max(5000),
  macros: MacrosSchema,
  calories: z.number().nonnegative().optional(),
});

const MealSwapSchema = PlanPreferencesSchema.extend({
  meal: z.object({
    name: z.string().max(300),
    mealType: z.enum(MEAL_TIMES).optional(),
    foods: z.array(PlanFoodSchema).min(1).max(30),
    totalCalories: z.number().nonnegative().max(8000),
    totalMacros: MacrosSchema.optional(),
  }),
  slotIndex: z.number().int().min(0).max(7),
  mealsPerDay: z.number().int().min(1).max(8),
  avoidFoods: z.array(z.string().max(200)).max(100).optional(),
  dayFoods: z.array(z.string().max(300)).max(60).optional(),
  fast: z.literal("fasting").optional(),
  weekday: z.number().int().min(0).max(6).optional(),
});

const MealRecipeSchema = z.object({
  meal: z.object({
    name: z.string().max(300),
    mealType: z.enum(MEAL_TIMES).optional(),
    foods: z.array(FoodGramItemSchema).min(1).max(30),
  }),
  dietaryPreference: PlanPreferencesSchema.shape.dietaryPreference,
  allergies: AllergiesSchema,
  appliances: AppliancesSchema,
});

const BatchPrepSchema = z.object({
  meals: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(300),
        mealType: z.enum(MEAL_TIMES).optional(),
        days: z.number().int().min(1).max(7),
        foods: z.array(FoodGramItemSchema).min(1).max(30),
      }),
    )
    .min(1)
    .max(6),
  dietaryPreference: PlanPreferencesSchema.shape.dietaryPreference,
  appliances: AppliancesSchema,
});

const FoodReportSchema = z.object({
  food: z.object({
    source: z.string().trim().min(1).max(40),
    id: z.union([z.string().trim().min(1).max(200), z.number()]),
    name: z.string().trim().min(1).max(300),
  }),
  issue: z.enum(FOOD_REPORT_ISSUES),
  note: z.string().trim().max(1000).optional(),
});

const FoodRequestSchema = z.object({
  name: z.string().trim().min(1).max(200),
  note: z.string().trim().max(1000).optional(),
});

const WorkoutPlanSchema = z.object({
  fitnessLevel: z.enum(["beginner", "intermediate", "advanced"]).optional(),
  goal: z.enum(["strength", "hypertrophy", "fitness", "fat_loss", "general"]).optional(),
  daysPerWeek: z.number().int().min(1).max(7).optional(),
  focus: z.enum(TRAINING_FOCUSES).optional(),
  profile: ProfileSchema.optional(),
  equipment: z
    .array(z.enum(WORKOUT_EQUIPMENT))
    .max(WORKOUT_EQUIPMENT.length)
    .optional(),
  injuries: z.array(z.enum(WORKOUT_INJURIES)).max(WORKOUT_INJURIES.length).optional(),
  sessionMinutes: z.number().int().min(20).max(120).optional(),
  variant: z.number().int().min(0).max(1_000_000).optional(),
  ramzanMode: z.boolean().optional(),
  seniorMode: z.boolean().optional(),
});

const shortText = (max: number) => z.string().trim().max(max);
const coachNumber = (max: number) => z.number().min(0).max(max);
const CoachMacrosSchema = z.object({
  kcal: coachNumber(20000),
  proteinG: coachNumber(2000),
  carbsG: coachNumber(3000),
  fatG: coachNumber(1000),
});

/** The coach's context is written by the app; everything is bounded so a prompt stays small. */
const CoachAskSchema = z.object({
  question: z.string().trim().min(1).max(1000),
  history: z
    .array(z.object({ role: z.enum(["user", "coach"]), text: shortText(2000) }))
    .max(12)
    .default([]),
  persona: z.object({
    name: shortText(40).min(1),
    title: shortText(60).min(1),
    gender: z.enum(["male", "female"]).optional(),
    role: shortText(30).optional(),
    region: shortText(30).optional(),
    tone: z.enum(["gentle", "balanced", "direct"]).optional(),
    specialty: shortText(140).optional(),
  }),
  context: z.object({
    now: z.object({ time: shortText(5), weekday: shortText(12) }),
    profile: z.object({
      sex: z.enum(["male", "female"]),
      age: z.number().int().min(10).max(120).optional(),
      heightCm: coachNumber(300).optional(),
      weightKg: coachNumber(400).optional(),
      targetWeightKg: coachNumber(400).optional(),
      goal: z.enum(["lose", "maintain", "gain"]).optional(),
      goalBody: shortText(30).optional(),
      pace: z.enum(["slow", "standard", "fast"]).optional(),
      diet: shortText(30).optional(),
      cuisine: shortText(30).optional(),
      allergies: z.array(shortText(40)).max(20).optional(),
      dislikes: z.array(shortText(60)).max(30).optional(),
      country: shortText(4).optional(),
      region: shortText(20).optional(),
      activity: shortText(30).optional(),
      dailyMovement: shortText(30).optional(),
      weeklyWorkouts: shortText(16).optional(),
      trainingExperience: shortText(20).optional(),
      trainingFocus: shortText(30).optional(),
      dietStepsOnly: z.boolean().optional(),
      workoutEquipment: z.array(shortText(30)).max(16).optional(),
      workoutSessionMinutes: z.number().int().min(5).max(240).optional(),
      injuries: z.array(shortText(30)).max(12).optional(),
      menopauseStage: shortText(30).optional(),
      conditions: z.array(shortText(40)).max(10).optional(),
      motivations: z.array(shortText(30)).max(8).optional(),
      eventDaysLeft: z.number().int().min(1).max(3650).optional(),
      cookingMinutes: z.number().int().min(5).max(240).optional(),
      mealCooks: z.record(shortText(20), shortText(20)).optional(),
      travel: z.object({ active: z.boolean(), foodSetup: shortText(30).optional() }).optional(),
      nudgeTone: z.enum(["gentle", "balanced", "direct"]).optional(),
      fasting: z.boolean().optional(),
    }),
    targets: CoachMacrosSchema.extend({ waterMl: coachNumber(20000).optional() }).optional(),
    today: z.object({
      eaten: CoachMacrosSchema.optional(),
      waterMl: coachNumber(20000).optional(),
      logged: z.array(shortText(120)).max(30),
    }),
    plan: z
      .array(
        z.object({
          slot: shortText(40),
          name: shortText(160),
          kcal: coachNumber(5000).optional(),
          proteinG: coachNumber(500).optional(),
          status: z.enum(["eaten", "skipped", "ahead"]),
        })
      )
      .max(10)
      .optional(),
    prepTonight: z.array(shortText(200)).max(10).optional(),
  }),
});

const CheckInSummaryBase = z.object({
  previous_tdee: z.number().positive().max(10000),
  new_tdee: z.number().positive().max(10000),
  goal_rate_kg: z.number().min(-5).max(5),
  new_daily_targets: z.object({
    kcal: z.number().positive().max(10000),
    protein_g: z.number().nonnegative().max(600),
    carbs_g: z.number().nonnegative().max(1500),
    fat_g: z.number().nonnegative().max(400),
  }),
  at_calorie_floor: z.boolean().optional(),
});
const TrendWeightKg = z.number().positive().max(400);
const WeeklyRateKg = z.number().min(-5).max(5);

const CheckInNarrateSchema = z.object({
  summary: z.union([
    CheckInSummaryBase.extend({
      status: z.literal("calibrated"),
      delta_tdee: z.number().min(-1000).max(1000),
      trend_weight_kg: TrendWeightKg,
      weekly_rate_kg: WeeklyRateKg,
    }),
    CheckInSummaryBase.extend({
      status: z.literal("insufficient_data"),
      reason: z.enum(CHECK_IN_HOLD_REASONS),
      delta_tdee: z.literal(0),
      trend_weight_kg: TrendWeightKg.optional(),
      weekly_rate_kg: WeeklyRateKg.optional(),
    }),
  ]),
});

const ParsePlanConstraintsSchema = z.object({
  note: z.string().trim().min(1).max(600),
  isIndianRegion: z.boolean().optional(),
});

const ParseWorkoutConstraintsSchema = z.object({
  note: z.string().trim().min(1).max(600),
  currentExercise: z.string().trim().max(120).optional(),
});

const VoiceWorkoutParseSchema = z.object({
  transcript: z.string().trim().min(1).max(4000),
  alternatives: z.array(z.string().trim().min(1).max(4000)).max(5).optional(),
  preferred_unit: z.enum(WEIGHT_UNITS).default("kg"),
  workout_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  recent_exercises: z
    .array(
      z.object({
        exercise_id: z.string().max(120).optional(),
        name: z.string().trim().min(1).max(160),
        last_weight_kg: z.number().nonnegative().max(1500).optional(),
        last_reps: z.number().int().positive().max(500).optional(),
        last_notes: z.string().max(400).optional(),
      }),
    )
    .max(40)
    .optional(),
  exercise_aliases: z
    .record(z.string().max(120), z.string().trim().min(1).max(160))
    .refine((r) => Object.keys(r).length <= 200)
    .optional(),
});

const PerHundred = (max: number) => z.number().nonnegative().max(max);
const ProductSwapsSchema = z.object({
  product: z.object({
    name: z.string().trim().min(1).max(200),
    liquid: z.boolean().optional(),
    per100g: z.object({
      kcal: PerHundred(950),
      protein: PerHundred(100),
      carbs: PerHundred(100),
      fat: PerHundred(100),
      sugar: PerHundred(100).optional(),
      addedSugar: PerHundred(100).optional(),
      fiber: PerHundred(100).optional(),
      saturatedFat: PerHundred(100).optional(),
      transFat: PerHundred(100).optional(),
      cholesterolMg: PerHundred(5000).optional(),
      sodiumMg: PerHundred(40000).optional(),
    }),
    ingredientsText: z.string().max(4000).optional(),
  }),
  profile: z.object({
    goal: z.enum(["lose", "maintain", "gain"]).optional(),
    conditions: z.array(z.enum(LIFESTYLE_CONDITIONS)).max(LIFESTYLE_CONDITIONS.length).optional(),
    diet: z.enum(DIETARY_PREFERENCES).optional(),
    allergies: AllergiesSchema.optional(),
  }),
});

/** What a generated recipe must respect, whatever it starts from. */
const RecipeRequestBase = z.object({
  targetCalories: z.number().min(80).max(3000).optional(),
  dietaryPreference: PlanPreferencesSchema.shape.dietaryPreference.optional(),
  allergies: AllergiesSchema.optional(),
  appliances: AppliancesSchema,
});

const RecipeCravingSchema = RecipeRequestBase.extend({
  prompt: z.string().trim().min(1).max(240),
  mealType: z.enum(MEAL_TIMES).optional(),
  maxBudgetInr: z.number().min(10).max(5000).optional(),
});

const RecipeImportUrlSchema = RecipeRequestBase.extend({
  url: z.string().trim().max(600).optional(),
  rawText: z.string().trim().max(5000).optional(),
});

const RecipeRateSchema = z.object({
  recipeId: z.string().trim().min(1).max(120),
  rating: z.number().min(1).max(5),
});

// --- App ------------------------------------------------------------------------

export function createApp(deps: AppDeps) {
  const { foods, photos, ai, db, cache, valkey } = deps;
  const auth =
    deps.auth ??
    createAuth({
      db,
      secret: "ripe-test-secret-for-unit-tests-only-32bytes",
      baseURL: "http://localhost:8000",
    });
  const recipes = createRecipeService({
    ai,
    cache,
    library: deps.recipeLibrary,
    resolveFood: (q) => foods.resolveCatalogFood(q),
    log: deps.logRequests ? (line) => { console.log(line); } : undefined,
    fetchPage: deps.fetchRecipePage,
  });

  // Shared Valkey-backed (or in-memory fallback) abuse limits.
  const aiLimit = createSharedRateLimiter({ limit: 30, windowMs: HOUR_MS, prefix: "ai", valkey });
  const planLimit = createSharedRateLimiter({ limit: 60, windowMs: HOUR_MS, prefix: "plan", valkey });
  const foodRequestLimit = createSharedRateLimiter({ limit: 30, windowMs: DAY_MS, prefix: "foodreq", valkey });
  const foodReportLimit = createSharedRateLimiter({ limit: 50, windowMs: DAY_MS, prefix: "foodrep", valkey });
  const recipeRateLimit = createSharedRateLimiter({ limit: 20, windowMs: DAY_MS, prefix: "reciperate", valkey });
  const trust = deps.trustedProxy ?? "none";
  const requestIp = (c: Context) =>
    resolveClientIp({
      trust,
      socketIp: socketAddress(c),
      forwardedFor: c.req.header("x-forwarded-for"),
      cfConnectingIp: c.req.header("cf-connecting-ip"),
    });
  const beforeAiCall = (c: Context, endpoint = c.req.path) => async () => {
    const user = await resolveOptionalUser(c, auth);
    if (deps.authRequired && !user) {
      throw new ApiError("unauthorized", "Sign in required");
    }
    await aiLimit(requestIp(c));
    if (user) {
      await checkAndConsumeAiQuota({ db, valkey, user });
    }
    void recordAiUsage({ db, userId: user?.id, endpoint, model: "gemini" });
  };

  const app = new Hono();
  app.onError((error, c) => errorHandler(error, c));
  app.notFound(() => {
    throw new ApiError("not_found", "No such endpoint");
  });
  if (deps.logRequests) app.use(logger());

  registerAuthAndSyncRoutes(app, {
    auth,
    db,
    valkey,
    photos,
    authRequired: deps.authRequired,
    webhookSecrets: deps.webhookSecrets,
  });

  // Checks the database too, so an uptime monitor sees a broken one.
  // `minAppVersion` tells old builds to update (lib/updates/minVersion.ts).
  app.get("/health", async (c) => {
    try {
      await db.select({ key: lookupCache.key }).from(lookupCache).limit(1);
    } catch {
      return c.json({ status: "db_unavailable" }, 503);
    }
    return c.json({ status: "ok", minAppVersion: deps.minAppVersion || null });
  });

  // --- Meal analysis --------------------------------------------------------

  app.post(
    "/v1/analyze/photo",
    bodyLimit({ maxSize: MAX_PHOTO_BYTES + 64 * 1024 }),
    async (c) => {
      const user = await resolveOptionalUser(c, auth);
      await beforeAiCall(c, "/v1/analyze/photo")();
      const form = await c.req.formData().catch(() => {
        throw new ApiError("bad_request", "Expected multipart form data");
      });
      const photo = form.get("photo");
      if (!(photo instanceof File) || !isSupportedImage(photo.type)) {
        throw new ApiError("bad_request", "Field 'photo' must be a JPEG, PNG, GIF or WebP image");
      }
      const mediaType = photo.type;
      const bytes = new Uint8Array(await photo.arrayBuffer());
      const personal = readPersonalField(form.get("personal"));
      const rawLocale = form.get("locale");
      const locale = typeof rawLocale === "string" && /^[a-z]{2}(?:-[A-Z]{2})?$/i.test(rawLocale.trim())
        ? rawLocale.trim()
        : undefined;
      const analysis = await foods.analyzePhoto({ data: bytes, mediaType }, personal, { locale });
      const photoId = await photos.save(bytes, mediaType, user?.id);
      return c.json<PhotoAnalysis>({ ...analysis, photoId });
    }
  );

  app.post("/v1/analyze/photo-key", async (c) => {
    const user = await resolveOptionalUser(c, auth);
    if (deps.authRequired && !user) throw new ApiError("unauthorized", "Sign in required");
    const { photoId, personal, locale } = await readJson(c, AnalyzePhotoKeySchema);
    const stored = await photos.load(photoId, user?.id);
    if (!stored || !isSupportedImage(stored.contentType)) {
      throw new ApiError("not_found", "Uploaded photo not found");
    }
    await beforeAiCall(c, "/v1/analyze/photo-key")();
    const analysis = await foods.analyzePhoto(
      { data: new Uint8Array(stored.bytes), mediaType: stored.contentType },
      personal,
      { locale },
    );
    return c.json<PhotoAnalysis>({ ...analysis, photoId });
  });

  app.post("/v1/analyze/text", async (c) => {
    const { description, personal } = await readJson(c, TextSchema);
    return c.json<MealAnalysis>(
      await foods.analyzeText(description, personal, {
        allowModel: true,
        beforeModelCall: beforeAiCall(c),
      }),
    );
  });

  app.post("/v1/analyze/correct", async (c) => {
    const user = await resolveOptionalUser(c, auth);
    const { items, correction, photoId } = await readJson(c, CorrectionSchema);
    const stored = photoId ? await photos.load(photoId, user?.id) : null;
    const image =
      stored && isSupportedImage(stored.contentType)
        ? { data: new Uint8Array(stored.bytes), mediaType: stored.contentType }
        : undefined;
    const { analysis, method, items: result } = await foods.analyzeCorrection(items, correction, {
      image,
      allowModel: true,
      beforeModelCall: beforeAiCall(c),
    });
    // Logged against what was recognized, to measure recognition accuracy.
    await db
      .insert(mealCorrections)
      .values({
        photoId: stored ? photoId : null,
        original: items,
        correction,
        result: result.map(({ name, grams }) => ({ name, grams })),
        method,
      })
      .catch((error: unknown) => { console.error("[corrections] log failed", error); });
    return c.json<MealAnalysis>(analysis);
  });

  app.post("/v1/analyze/label", async (c) => {
    const { label, personal } = await readJson(c, LabelSchema);
    return c.json<MealAnalysis>(await foods.analyzeLabel(label, personal));
  });

  // --- Foods ----------------------------------------------------------------

  app.post("/v1/foods/requests", async (c) => {
    const { name, note } = await readJson(c, FoodRequestSchema);
    await foodRequestLimit(requestIp(c));
    await db.insert(foodRequests).values({ name, note: note || null });
    return c.body(null, 204);
  });

  app.post("/v1/foods/reports", async (c) => {
    const { food, issue, note } = await readJson(c, FoodReportSchema);
    await foodReportLimit(requestIp(c));
    await db.insert(foodReports).values({
      foodSource: food.source,
      foodId: String(food.id),
      foodName: food.name,
      issue,
      note: note || null,
    });
    return c.body(null, 204);
  });

  app.get("/v1/foods/barcode/:code", async (c) => {
    const locale = c.req.query("locale") ?? "en-IN";
    return c.json<BarcodeResponse>({ product: await foods.barcode(c.req.param("code"), locale) });
  });

  // --- Plans ----------------------------------------------------------------

  app.post("/v1/plans/meal", async (c) => {
    await planLimit(requestIp(c));
    const options = await readJson(c, MealPlanSchema);
    const plan = generateMealPlan(options);
    return c.json<MealPlanResponse>({ plan });
  });

  // Rules-made, so no model limit: swapping is meant to be tapped freely.
  app.post("/v1/plans/meal/swap", async (c) => {
    const request = await readJson(c, MealSwapSchema);
    return c.json<MealSwapResponse>({ alternatives: suggestMealSwaps(request) });
  });

  app.post("/v1/plans/meal/recipe", async (c) => {
    const request = await readJson(c, MealRecipeSchema);
    const recipe = await recipes.recipe(request, {
      beforeModelCall: beforeAiCall(c),
    });
    return c.json<MealRecipeResponse>({ recipe });
  });

  app.post("/v1/plans/prep/batch", async (c) => {
    const request = await readJson(c, BatchPrepSchema);
    const timeline = await recipes.batchPrep(request, {
      beforeModelCall: beforeAiCall(c),
    });
    return c.json<BatchPrepResponse>({ timeline });
  });

  app.post("/v1/recipes/craving", async (c) => {
    const request = await readJson(c, RecipeCravingSchema);
    const result = await recipes.cravingRecipe(request, {
      allowModel: true,
      beforeModelCall: beforeAiCall(c),
    });
    return c.json<RecipeCatalogResponse>(result);
  });

  app.post("/v1/recipes/import-url", async (c) => {
    const request = await readJson(c, RecipeImportUrlSchema);
    const result = await recipes.importRecipeFromUrl(request, {
      allowModel: true,
      beforeModelCall: beforeAiCall(c),
    });
    return c.json<RecipeCatalogResponse>(result);
  });

  // Records a user rating and promotes to community_verified at >= 3 ratings averaging >= 4.0.
  app.post("/v1/recipes/rate", async (c) => {
    const request = await readJson(c, RecipeRateSchema);
    const ip = requestIp(c);
    await recipeRateLimit(ip);
    const result = await recipes.rateRecipe(request, { clientIp: ip });
    return c.json<RecipeRateResponse>(result);
  });

  // Parses unstructured dietary/kitchen preference notes into solver constraints (deterministic-first).
  app.post("/v1/plans/constraints/parse", async (c) => {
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
        return c.json<ParsePlanConstraintsResponse>({
          avoidFoods,
          ...(meatFreeWeekdays?.length ? { meatFreeWeekdays } : {}),
          ...(kitchenAppliances?.length ? { kitchenAppliances } : {}),
          summary,
          generatedByModel: true,
        });
      }
    } catch {
      // Deterministic offline/keyword parser catches any outage.
    }
    return c.json<ParsePlanConstraintsResponse>(deterministic);
  });

  app.post("/v1/plans/workout", async (c) => {
    await planLimit(requestIp(c));
    const options = await readJson(c, WorkoutPlanSchema);
    const plan = generateWorkoutPlan(options);
    return c.json<WorkoutPlanResponse>({ plan });
  });

  // Parses unstructured workout pain/time notes into swap/injury triggers & form cues (deterministic-first).
  app.post("/v1/plans/workout/constraints/parse", async (c) => {
    const { note, currentExercise } = await readJson(c, ParseWorkoutConstraintsSchema);
    const deterministic = parseWorkoutConstraintNote(note, currentExercise);
    const hasDeterministicMatch =
      deterministic.injuries.length > 0 ||
      deterministic.sessionMinutes !== undefined ||
      deterministic.swapExercise !== undefined;
    if (hasDeterministicMatch) {
      return c.json<ParseWorkoutConstraintsResponse>(deterministic);
    }
    try {
      await beforeAiCall(c)();
      const parsed = await ai.json(workoutConstraintsPrompt(note, currentExercise), {
        schema: WORKOUT_CONSTRAINTS_SCHEMA,
        maxOutputTokens: 1024,
      });
      if (parsed && typeof parsed === "object") {
        const rec = parsed as Record<string, unknown>;
        const injuries = Array.isArray(rec.injuries)
          ? [...new Set(rec.injuries.filter((i): i is typeof WORKOUT_INJURIES[number] =>
              (WORKOUT_INJURIES as readonly string[]).includes(String(i))
            ))]
          : deterministic.injuries;
        const rawMin = typeof rec.sessionMinutes === "number" ? Math.round(rec.sessionMinutes) : undefined;
        const sessionMinutes =
          rawMin !== undefined && Number.isFinite(rawMin)
            ? Math.min(120, Math.max(20, rawMin))
            : deterministic.sessionMinutes;
        const swapExercise =
          typeof rec.swapExercise === "string" && rec.swapExercise.trim()
            ? rec.swapExercise.trim().slice(0, 120)
            : deterministic.swapExercise;
        const formCues = Array.isArray(rec.formCues)
          ? rec.formCues.filter((s): s is string => typeof s === "string" && s.trim().length > 0).map((s) => s.trim()).slice(0, 3)
          : deterministic.formCues;
        const summary =
          typeof rec.summary === "string" && rec.summary.trim() ? rec.summary.trim() : deterministic.summary;
        return c.json<ParseWorkoutConstraintsResponse>({
          injuries,
          ...(sessionMinutes !== undefined ? { sessionMinutes } : {}),
          ...(swapExercise ? { swapExercise } : {}),
          formCues: formCues.length > 0 ? formCues : deterministic.formCues,
          summary,
          generatedByModel: true,
        });
      }
    } catch {
      // Deterministic offline/keyword parser catches any outage.
    }
    return c.json<ParseWorkoutConstraintsResponse>(deterministic);
  });

  /** Voice-first Gym Logger: deterministic-first, escalates to Gemini only when unparsed or ambiguous. */
  app.post("/v1/workout/voice/parse", async (c) => {
    const requestBody = await readJson(c, VoiceWorkoutParseSchema);
    const deterministic = parseVoiceWorkoutTranscript(requestBody);
    if (deterministic.exercises.length > 0 && deterministic.ambiguities.length === 0) {
      return c.json<VoiceWorkoutParseResponse>(deterministic);
    }

    const workoutDate = requestBody.workout_date ?? deterministic.workout_date;
    const recentExercises = requestBody.recent_exercises ?? [];
    const exerciseAliases = requestBody.exercise_aliases ?? {};

    try {
      await beforeAiCall(c)();
      const parsed = await ai.json(
        voiceWorkoutParsePrompt({
          transcript: requestBody.transcript,
          alternatives: requestBody.alternatives ?? [],
          preferredUnit: requestBody.preferred_unit,
          workoutDate,
          recentExercises,
          exerciseAliases,
          canonicalNames: EXERCISE_LIBRARY.map((e) => e.name),
        }),
        { schema: VOICE_WORKOUT_SCHEMA, maxOutputTokens: 2048 },
      );

      const normalized = normalizeModelVoiceWorkout(parsed, {
        fallbackDate: workoutDate,
        preferredUnit: requestBody.preferred_unit,
        recentExercises,
        exerciseAliases,
      });
      if (normalized) {
        return c.json<VoiceWorkoutParseResponse>({
          ...normalized,
          generatedByModel: true,
        });
      }
    } catch {
      // Deterministic offline/rule-based parser handles model outages or timeouts gracefully.
    }

    return c.json<VoiceWorkoutParseResponse>(deterministic);
  });

  /**
   * The in-app coach: one answer to a personal question, grounded in the
   * context the app sends.
   */
  app.post("/v1/coach/ask", async (c) => {
    const { question, history, persona, context } = await readJson(c, CoachAskSchema);
    await beforeAiCall(c)();
    const raw = await ai.json(coachPrompt({ question, history, persona, context }), {
      schema: COACH_ANSWER_SCHEMA,
      maxOutputTokens: 2048,
    });
    const answer =
      raw && typeof raw === "object" && "answer" in raw && typeof raw.answer === "string" ? raw.answer.trim() : "";
    if (!answer) throw new ApiError("ai_unavailable", "The coach couldn't answer that. Try again.");
    return c.json<CoachAskResponse>({ answer });
  });

  /** Explains deterministic weekly check-in numbers; free users get deterministic narrative, paid users get AI narration. */
  app.post("/v1/nutrition/checkin/narrate", async (c) => {
    const { summary } = await readJson(c, CheckInNarrateSchema);
    const user = await resolveOptionalUser(c, auth);
    const entitlement = user ? await getUserEntitlement(db, valkey, user.id) : null;
    if (user && !entitlement?.isPaid) {
      return c.json<CheckInNarrateResponse>({
        narrative: formatCheckInFallbackNarrative(summary),
        generatedByModel: false,
      });
    }
    try {
      await beforeAiCall(c)();
      const raw = await ai.json(checkInNarrativePrompt(summary), {
        schema: CHECK_IN_NARRATIVE_SCHEMA,
        maxOutputTokens: 1024,
      });
      const text =
        raw && typeof raw === "object" && "narrative" in raw && typeof raw.narrative === "string"
          ? raw.narrative.trim()
          : "";
      if (text) {
        return c.json<CheckInNarrateResponse>({ narrative: text, generatedByModel: true });
      }
    } catch {
      // Fall back cleanly if the model is unavailable or quota is tight.
    }
    return c.json<CheckInNarrateResponse>({
      narrative: formatCheckInFallbackNarrative(summary),
      generatedByModel: false,
    });
  });

  /** Better picks than a scanned pack, for this person. The verdict itself is worked out on the phone. */
  app.post("/v1/products/swaps", async (c) => {
    const body = await readJson(c, ProductSwapsSchema);
    return c.json<ProductSwapsResponse>(await suggestProductSwaps(ai, body, beforeAiCall(c), cache));
  });

  // --- Photos ---------------------------------------------------------------

  app.get("/v1/photos/:id", async (c) => {
    const user = await resolveOptionalUser(c, auth);
    const photo = await photos.load(c.req.param("id"), user?.id);
    if (!photo) throw new ApiError("not_found", "No such photo");
    return c.body(new Uint8Array(photo.bytes), 200, {
      "Content-Type": photo.contentType,
      "Cache-Control": "private, max-age=31536000, immutable",
    });
  });

  return app;
}

/**
 * The photo form's optional `personal` field (JSON). A bad one is ignored,
 * not an error: it only refines the estimate.
 */
function readPersonalField(value: unknown): PersonalContext | undefined {
  if (typeof value !== "string" || value.length === 0 || value.length > 64 * 1024) return undefined;
  try {
    const parsed = PersonalSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

function isSupportedImage(type: string): type is SupportedImageType {
  return (SUPPORTED_IMAGE_TYPES as readonly string[]).includes(type);
}

/** The peer address when served by @hono/node-server; undefined under `app.request` in tests. */
function socketAddress(c: Context): string | undefined {
  try {
    return getConnInfo(c).remote.address;
  } catch {
    return undefined;
  }
}

const VALID_VOICE_SET_TYPES = new Set<string>(VOICE_WORKOUT_SET_TYPES);

function normalizeModelVoiceWorkout(
  raw: unknown,
  context: {
    fallbackDate: string;
    preferredUnit: WeightUnit;
    recentExercises: z.infer<typeof VoiceWorkoutParseSchema>["recent_exercises"];
    exerciseAliases: Record<string, string>;
  },
): Omit<VoiceWorkoutParseResponse, "generatedByModel"> | null {
  if (!raw || typeof raw !== "object") return null;
  const rec = raw as Record<string, unknown>;
  if (!Array.isArray(rec.exercises)) return null;

  const exercises: VoiceWorkoutExercise[] = [];
  for (const item of rec.exercises) {
    if (!item || typeof item !== "object") continue;
    const ex = item as Record<string, unknown>;
    const rawName = typeof ex.raw_name === "string" && ex.raw_name.trim() ? ex.raw_name.trim() : "";
    const normName = typeof ex.normalized_name === "string" && ex.normalized_name.trim() ? ex.normalized_name.trim() : rawName;
    if (!normName) continue;

    const resolved = resolveCanonicalExercise(normName, {
      exerciseAliases: context.exerciseAliases,
      recentExercises: context.recentExercises,
    });

    const setsRaw = Array.isArray(ex.sets) ? ex.sets : [];
    const sets: VoiceWorkoutSet[] = [];
    for (const s of setsRaw as unknown[]) {
      if (!s || typeof s !== "object") continue;
      const sr = s as Record<string, unknown>;
      const setType: VoiceWorkoutSetType =
        typeof sr.set_type === "string" && VALID_VOICE_SET_TYPES.has(sr.set_type)
          ? (sr.set_type as VoiceWorkoutSetType)
          : "working";
      const weight =
        typeof sr.weight === "number" && Number.isFinite(sr.weight) && sr.weight >= 0
          ? Math.min(1500, round1(sr.weight))
          : 0;
      const unit: WeightUnit = WEIGHT_UNITS.find((u) => u === sr.unit) ?? context.preferredUnit;
      const reps =
        typeof sr.reps === "number" && Number.isFinite(sr.reps) && sr.reps > 0
          ? Math.min(500, Math.round(sr.reps))
          : 1;
      const rpe =
        typeof sr.rpe === "number" && Number.isFinite(sr.rpe) && sr.rpe >= 5 && sr.rpe <= 10
          ? round1(sr.rpe)
          : null;
      const notes = typeof sr.notes === "string" && sr.notes.trim() ? sr.notes.trim().slice(0, 300) : null;

      sets.push({
        set_number: sets.length + 1,
        set_type: setType,
        weight,
        unit,
        reps,
        rpe,
        notes,
      });
    }

    if (sets.length === 0) continue;
    exercises.push({
      raw_name: rawName || resolved.name,
      normalized_name: resolved.name,
      exercise_id: resolved.id,
      muscle_group: resolved.muscleGroup,
      equipment: resolved.equipment,
      sets,
    });
  }

  if (exercises.length === 0) return null;

  const workoutDate =
    typeof rec.workout_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rec.workout_date)
      ? rec.workout_date
      : context.fallbackDate;

  const workoutTitle =
    typeof rec.workout_title === "string" && rec.workout_title.trim()
      ? rec.workout_title.trim().slice(0, 80)
      : undefined;

  const overallNotes =
    typeof rec.overall_notes === "string" && rec.overall_notes.trim()
      ? rec.overall_notes.trim().slice(0, 500)
      : null;

  const ambiguities = Array.isArray(rec.ambiguities)
    ? rec.ambiguities
        .filter((a): a is string => typeof a === "string" && a.trim().length > 0)
        .map((a) => a.trim().slice(0, 300))
    : [];

  return {
    workout_date: workoutDate,
    ...(workoutTitle ? { workout_title: workoutTitle } : {}),
    overall_notes: overallNotes,
    exercises,
    ambiguities,
  };
}
