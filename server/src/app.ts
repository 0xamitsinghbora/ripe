import { and, desc, eq, sql } from "drizzle-orm";
import { Hono, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { logger } from "hono/logger";
import { z } from "zod";
import type {
  AuthResponse,
  BarcodeResponse,
  BatchPrepResponse,
  CheckInNarrateResponse,
  EmailVerifyResponse,
  ParsePlanConstraintsResponse,
  ParseWorkoutConstraintsResponse,
  RecipeCatalogResponse,
  RecipeRateResponse,
  SignInResponse,
  MealAnalysis,
  MealPlanResponse,
  MealRecipeResponse,
  MealSwapResponse,
  PersonalContext,
  PhotoAnalysis,
  SubscriptionStatus,
  SyncPullResponse,
  SyncPushResponse,
  VoiceWorkoutExercise,
  VoiceWorkoutParseResponse,
  VoiceWorkoutSet,
  VoiceWorkoutSetType,
  WorkoutPlanResponse,
} from "../../shared/api";
import type { ProfileData } from "../../shared/domain";
import { CONTAINER_KINDS, FEEDBACK_CATEGORIES, FOOD_REPORT_ISSUES } from "../../shared/api";
import { KITCHEN_APPLIANCES, LEARNED_UNITS, WORKOUT_INJURIES } from "../../shared/domain";
import { hidesTargets } from "../../shared/safety";
import { SUPPORTED_IMAGE_TYPES, type Ai, type SupportedImageType } from "./ai/model";
import { checkInNarrativePrompt, planConstraintsPrompt, voiceWorkoutParsePrompt, workoutConstraintsPrompt } from "./ai/prompts";
import { CHECK_IN_NARRATIVE_SCHEMA, PLAN_CONSTRAINTS_SCHEMA, VOICE_WORKOUT_SCHEMA, WORKOUT_CONSTRAINTS_SCHEMA } from "./ai/schemas";
import { parsePlanConstraintNote, parseVoiceWorkoutTranscript, parseWorkoutConstraintNote, resolveCanonicalExercise } from "../../shared/planning";
import { EXERCISE_LIBRARY } from "../../shared/planning/exerciseLibrary";
import { revokeRefreshToken, rotateRefreshToken, safeEqual, verifyAccessToken } from "./auth/tokens";
import type { Db } from "./db/client";
import { feedback, foodReports, foodRequests, mealCorrections, photos as photoRows, records } from "./db/schema";
import { legalPage } from "./legal";
import { ApiError, errorHandler, readJson } from "./http";
import { generateMealPlan, suggestMealSwaps } from "./plans/mealPlan";
import type { RecipeLibrary } from "./plans/recipes/recipeLibrary";
import { generateWorkoutPlan } from "./plans/workoutPlan";
import { createRateLimiter } from "./rateLimit";
import type { AccountService } from "./services/accounts";
import type { LookupCache } from "./services/cache";
import { createRecipeService } from "./services/recipes";
import type { FoodService } from "./services/foods";
import { MAX_PHOTO_BYTES, type PhotoStore } from "./services/photos";
import type { SubscriptionService } from "./services/subscriptions";
import type { SyncService } from "./services/sync";

export type AppDeps = {
  db: Db;
  ai: Ai;
  jwtSecret: string;
  accounts: AccountService;
  foods: FoodService;
  photos: PhotoStore;
  sync: SyncService;
  subscriptions: SubscriptionService;
  /** Shared key-value cache; recipes are kept here so a meal is written once for everyone. */
  cache: LookupCache;
  /** Recipes written ahead of time for the plan engine's meals; checked before the cache. */
  recipeLibrary?: RecipeLibrary;
  /** The Authorization header RevenueCat's webhook must send. Unset: webhook off. */
  revenueCatWebhookAuth?: string;
  /** Log each request. Off in tests. */
  logRequests?: boolean;
  /** Oldest app version allowed to run (semver); reported by /health. Empty: none. */
  minAppVersion?: string;
  /** Contact for privacy and data requests, shown in /legal pages. */
  legalContactEmail?: string;
  /** Unexpected (non-ApiError) errors, for crash reporting. */
  reportError?: (error: unknown) => void;
};

type AppEnv = { Variables: { userId: string } };

const MAX_SYNC_BATCH = 500;

// --- Request schemas -----------------------------------------------------------

const RefreshSchema = z.object({ refreshToken: z.string().min(1) });
const EmailStartSchema = z.object({ email: z.email() });
const EmailVerifySchema = z.object({ email: z.email(), code: z.string().regex(/^\s*\d{6}\s*$/) });
const ProviderSignInSchema = z.object({
  idToken: z.string().min(1).max(8000),
  nonce: z.string().min(1).max(200).optional(),
});

const SyncPushSchema = z.object({
  changes: z
    .array(
      z.object({
        collection: z.string().min(1).max(64),
        id: z.string().min(1).max(200),
        data: z.unknown(),
        deleted: z.boolean(),
        updatedAt: z.number().int().nonnegative(),
      })
    )
    .max(MAX_SYNC_BATCH),
});

/** The user's containers and remembered corrections (ISS-041, ISS-042); bounded so a request stays small. */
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

const MacrosSchema = z.object({ protein: z.number(), fat: z.number(), carbs: z.number() });
// Profiles are owned by the app's domain types; the generators only read a
// few optional fields, each defensively, so the shape is not re-validated here.
const ProfileSchema = z.looseObject({}) as unknown as z.ZodType<ProfileData>;

const PlanPreferencesSchema = z.object({
  locale: z.object({
    countryCode: z.string().max(3).optional(),
    currencySymbol: z.string().min(1).max(8),
    isIndianRegion: z.boolean(),
  }),
  dietaryPreference: z.enum([
    "none", "vegetarian", "veg", "vegan", "eggetarian", "no_beef", "jain", "pescatarian", "halal", "kosher",
  ]),
  culinaryPreference: z
    .enum(["auto", "east_asian", "mediterranean", "latin_american", "middle_eastern", "indian", "global"])
    .optional(),
  allergies: z.array(z.string().max(60)).max(30),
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
  fast: z.literal("vrat").optional(),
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
    mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]).optional(),
    foods: z.array(PlanFoodSchema).min(1).max(30),
    totalCalories: z.number().nonnegative().max(8000),
    totalMacros: MacrosSchema.optional(),
  }),
  slotIndex: z.number().int().min(0).max(7),
  mealsPerDay: z.number().int().min(1).max(8),
  avoidFoods: z.array(z.string().max(200)).max(100).optional(),
  dayFoods: z.array(z.string().max(300)).max(60).optional(),
  fast: z.literal("vrat").optional(),
  weekday: z.number().int().min(0).max(6).optional(),
});

const MealRecipeSchema = z.object({
  meal: z.object({
    name: z.string().max(300),
    mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]).optional(),
    foods: z
      .array(z.object({ name: z.string().trim().min(1).max(200), grams: z.number().nonnegative().max(5000) }))
      .min(1)
      .max(30),
  }),
  dietaryPreference: PlanPreferencesSchema.shape.dietaryPreference,
  allergies: z.array(z.string().max(60)).max(30),
  appliances: z.array(z.enum(KITCHEN_APPLIANCES)).max(KITCHEN_APPLIANCES.length).optional(),
  language: z.string().max(16),
});

const BatchPrepSchema = z.object({
  meals: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(300),
        mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]).optional(),
        days: z.number().int().min(1).max(7),
        foods: z
          .array(z.object({ name: z.string().trim().min(1).max(200), grams: z.number().nonnegative().max(5000) }))
          .min(1)
          .max(30),
      }),
    )
    .min(1)
    .max(6),
  dietaryPreference: PlanPreferencesSchema.shape.dietaryPreference,
  appliances: z.array(z.enum(KITCHEN_APPLIANCES)).max(KITCHEN_APPLIANCES.length).optional(),
  language: z.string().max(16),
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

const FeedbackSchema = z.object({
  category: z.enum(FEEDBACK_CATEGORIES),
  message: z.string().trim().min(1).max(4000),
  appVersion: z.string().max(50).optional(),
  updateId: z.string().max(100).optional(),
  channel: z.string().max(50).optional(),
  platform: z.string().max(20).optional(),
});

/**
 * Pregnant, breastfeeding, eating disorder, or a doctor-treated condition: no
 * meal or workout plans (ISS-021/022). The app hides the way in; this stops
 * old builds and direct calls.
 */
function refuseGatedPlan(profile: ProfileData | undefined): void {
  if (hidesTargets(profile)) {
    throw new ApiError("forbidden", "Plans are not made for this health answer; a doctor guides it");
  }
}

const WorkoutPlanSchema = z.object({
  fitnessLevel: z.enum(["beginner", "intermediate", "advanced"]).optional(),
  goal: z.enum(["strength", "hypertrophy", "fitness", "fat_loss", "general"]).optional(),
  daysPerWeek: z.number().int().min(1).max(7).optional(),
  focus: z.enum(["hypertrophy", "strength", "fitness"]).optional(),
  profile: ProfileSchema.optional(),
  equipment: z
    .array(z.enum(["barbell", "dumbbell", "machine", "cable", "bodyweight", "kettlebell", "band"]))
    .max(7)
    .optional(),
  injuries: z.array(z.enum(WORKOUT_INJURIES)).max(WORKOUT_INJURIES.length).optional(),
  sessionMinutes: z.number().int().min(20).max(120).optional(),
  variant: z.number().int().min(0).max(1_000_000).optional(),
  ramzanMode: z.boolean().optional(),
  seniorMode: z.boolean().optional(),
});

const CheckInNarrateSchema = z.object({
  summary: z.union([
    z.object({
      status: z.literal("calibrated"),
      previous_tdee: z.number().positive().max(10000),
      new_tdee: z.number().positive().max(10000),
      delta_tdee: z.number().min(-1000).max(1000),
      trend_weight_kg: z.number().positive().max(400),
      weekly_rate_kg: z.number().min(-5).max(5),
      goal_rate_kg: z.number().min(-5).max(5),
      new_daily_targets: z.object({
        kcal: z.number().positive().max(10000),
        protein_g: z.number().nonnegative().max(600),
        carbs_g: z.number().nonnegative().max(1500),
        fat_g: z.number().nonnegative().max(400),
      }),
      at_calorie_floor: z.boolean().optional(),
    }),
    z.object({
      status: z.literal("insufficient_data"),
      reason: z.enum(["cold_start", "low_weigh_ins", "low_log_coverage", "no_recent_weight"]),
      previous_tdee: z.number().positive().max(10000),
      new_tdee: z.number().positive().max(10000),
      delta_tdee: z.literal(0),
      trend_weight_kg: z.number().positive().max(400).optional(),
      weekly_rate_kg: z.number().min(-5).max(5).optional(),
      goal_rate_kg: z.number().min(-5).max(5),
      new_daily_targets: z.object({
        kcal: z.number().positive().max(10000),
        protein_g: z.number().nonnegative().max(600),
        carbs_g: z.number().nonnegative().max(1500),
        fat_g: z.number().nonnegative().max(400),
      }),
      at_calorie_floor: z.boolean().optional(),
    }),
  ]),
  language: z.enum(["en", "hi"]).optional(),
});

const ParsePlanConstraintsSchema = z.object({
  note: z.string().trim().min(1).max(600),
  isIndianRegion: z.boolean().optional(),
  language: z.enum(["en", "hi"]).optional(),
});

const ParseWorkoutConstraintsSchema = z.object({
  note: z.string().trim().min(1).max(600),
  currentExercise: z.string().trim().max(120).optional(),
  language: z.enum(["en", "hi"]).optional(),
});

const VoiceWorkoutParseSchema = z.object({
  transcript: z.string().trim().min(1).max(4000),
  alternatives: z.array(z.string().trim().min(1).max(4000)).max(5).optional(),
  preferred_unit: z.enum(["kg", "lbs"]).default("kg"),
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
  language: z.enum(["en", "hi"]).optional(),
});

const RecipeCravingSchema = z.object({
  prompt: z.string().trim().min(1).max(240),
  mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]).optional(),
  targetCalories: z.number().min(80).max(3000).optional(),
  maxBudgetInr: z.number().min(10).max(5000).optional(),
  dietaryPreference: PlanPreferencesSchema.shape.dietaryPreference.optional(),
  allergies: z.array(z.string().max(60)).max(30).optional(),
  appliances: z.array(z.enum(KITCHEN_APPLIANCES)).max(KITCHEN_APPLIANCES.length).optional(),
  language: z.string().max(16).optional(),
});

const RecipeImportUrlSchema = z.object({
  url: z.string().trim().max(600).optional(),
  rawText: z.string().trim().max(5000).optional(),
  targetCalories: z.number().min(80).max(3000).optional(),
  dietaryPreference: PlanPreferencesSchema.shape.dietaryPreference.optional(),
  allergies: z.array(z.string().max(60)).max(30).optional(),
  appliances: z.array(z.enum(KITCHEN_APPLIANCES)).max(KITCHEN_APPLIANCES.length).optional(),
  language: z.string().max(16).optional(),
});

const RecipeRateSchema = z.object({
  recipeId: z.string().trim().min(1).max(120),
  rating: z.number().min(1).max(5),
});

// --- App ------------------------------------------------------------------------

export function createApp(deps: AppDeps) {
  const { accounts, foods, photos, sync, subscriptions, ai, db, jwtSecret, cache } = deps;
  const recipes = createRecipeService({
    ai,
    cache,
    library: deps.recipeLibrary,
    resolveFood: (q) => foods.resolveCatalogFood(q),
    log: deps.logRequests ? (line) => { console.log(line); } : undefined,
  });

  // Per-user limits on the expensive (model-backed) endpoints, and per-IP on sign-up.
  const aiLimit = createRateLimiter({ limit: 30, windowMs: 60 * 60 * 1000 });
  // Plans cost no model call (ADR 0005): an ordinary limit, apart from the photo budget.
  const planLimit = createRateLimiter({ limit: 60, windowMs: 60 * 60 * 1000 });
  const guestLimit = createRateLimiter({ limit: 20, windowMs: 60 * 60 * 1000 });
  const signInLimit = createRateLimiter({ limit: 30, windowMs: 60 * 60 * 1000 });
  const foodRequestLimit = createRateLimiter({ limit: 30, windowMs: 24 * 60 * 60 * 1000 });
  const feedbackLimit = createRateLimiter({ limit: 20, windowMs: 24 * 60 * 60 * 1000 });
  const foodReportLimit = createRateLimiter({ limit: 50, windowMs: 24 * 60 * 60 * 1000 });
  const exportLimit = createRateLimiter({ limit: 10, windowMs: 24 * 60 * 60 * 1000 });
  /** Before every model call: the hourly limit, then the account's daily cap. */
  const beforeModelCall = async (userId: string) => {
    aiLimit(userId);
    await subscriptions.chargeModelCall(userId);
  };
  // Each refresh is a RevenueCat API call.
  const refreshLimit = createRateLimiter({ limit: 20, windowMs: 60 * 60 * 1000 });

  const app = new Hono<AppEnv>();
  app.onError((error, c) => {
    if (!(error instanceof ApiError)) deps.reportError?.(error);
    return errorHandler(error, c);
  });
  app.notFound(() => {
    throw new ApiError("not_found", "No such endpoint");
  });
  if (deps.logRequests) app.use(logger());

  const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
    const token = bearer(c.req.header("Authorization"));
    if (!token) throw new ApiError("unauthorized", "Sign-in required");
    c.set("userId", await verifyAccessToken(jwtSecret, token));
    await next();
  };

  // Checks the database too, so an uptime monitor sees a broken one.
  // `minAppVersion` tells old builds to update (lib/updates/minVersion.ts).
  app.get("/health", async (c) => {
    try {
      await db.execute(sql`select 1`);
    } catch (error) {
      deps.reportError?.(error);
      return c.json({ status: "db_unavailable" }, 503);
    }
    return c.json({ status: "ok", minAppVersion: deps.minAppVersion || null });
  });

  // Public pages the app, store listings and Data Safety form link to.
  for (const page of ["privacy", "terms"] as const) {
    app.get(`/legal/${page}`, (c) =>
      c.html(legalPage(page, deps.legalContactEmail ?? ""), 200, { "Cache-Control": "public, max-age=3600" })
    );
  }

  // --- Auth -----------------------------------------------------------------

  app.post("/v1/auth/guest", async (c) => {
    guestLimit(clientIp(c.req.header("x-forwarded-for"), c.req.header("cf-connecting-ip")));
    return c.json<AuthResponse>(await accounts.createGuest(), 201);
  });

  app.post("/v1/auth/refresh", async (c) => {
    const { refreshToken } = await readJson(c, RefreshSchema);
    const { userId, tokens } = await rotateRefreshToken(db, jwtSecret, refreshToken);
    return c.json<AuthResponse>({ account: await accounts.account(userId), tokens });
  });

  app.post("/v1/auth/logout", async (c) => {
    const { refreshToken } = await readJson(c, RefreshSchema);
    await revokeRefreshToken(db, refreshToken);
    return c.body(null, 204);
  });

  app.post("/v1/auth/email/start", async (c) => {
    const { email } = await readJson(c, EmailStartSchema);
    await accounts.startEmail(email);
    return c.body(null, 204);
  });

  app.post("/v1/auth/email/verify", async (c) => {
    const { email, code } = await readJson(c, EmailVerifySchema);
    // Optional: a signed-in guest gets the email linked instead of a new account.
    const token = bearer(c.req.header("Authorization"));
    const currentUserId = token ? await verifyAccessToken(jwtSecret, token).catch(() => null) : null;
    return c.json<EmailVerifyResponse>(await accounts.verifyEmail(email, code, currentUserId));
  });

  for (const provider of ["apple", "google"] as const) {
    app.post(`/v1/auth/${provider}`, async (c) => {
      signInLimit(clientIp(c.req.header("x-forwarded-for"), c.req.header("cf-connecting-ip")));
      const { idToken, nonce } = await readJson(c, ProviderSignInSchema);
      // Like email: a signed-in guest is upgraded rather than replaced.
      const token = bearer(c.req.header("Authorization"));
      const currentUserId = token ? await verifyAccessToken(jwtSecret, token).catch(() => null) : null;
      return c.json<SignInResponse>(await accounts.signInWithProvider(provider, idToken, nonce, currentUserId));
    });
  }

  // --- Account --------------------------------------------------------------

  app.get("/v1/me", requireUser, async (c) => c.json(await accounts.account(c.get("userId"))));

  app.delete("/v1/me", requireUser, async (c) => {
    const userId = c.get("userId");
    await accounts.deleteAccount(userId);
    await photos.removeAll(userId);
    return c.body(null, 204);
  });

  /** Everything the server holds about the account, as one JSON file (data portability). */
  app.get("/v1/me/export", requireUser, async (c) => {
    const userId = c.get("userId");
    exportLimit(userId);
    const [account, subscription, synced, photoList, sentFeedback, requested, reported, corrections] = await Promise.all([
      accounts.account(userId),
      subscriptions.status(userId),
      db.select().from(records).where(and(eq(records.userId, userId), eq(records.deleted, false))),
      db.select().from(photoRows).where(eq(photoRows.userId, userId)).orderBy(desc(photoRows.createdAt)),
      db.select().from(feedback).where(eq(feedback.userId, userId)),
      db.select().from(foodRequests).where(eq(foodRequests.userId, userId)),
      db.select().from(foodReports).where(eq(foodReports.userId, userId)),
      db.select().from(mealCorrections).where(eq(mealCorrections.userId, userId)),
    ]);
    const data: Record<string, Record<string, unknown>> = {};
    for (const row of synced) (data[row.collection] ??= {})[row.id] = row.data;
    return c.json(
      {
        exportedAt: new Date().toISOString(),
        account,
        subscription,
        data,
        photos: photoList.map((p) => ({ id: p.id, contentType: p.contentType, bytes: p.bytes, createdAt: p.createdAt, url: `/v1/photos/${p.id}` })),
        feedback: sentFeedback.map(({ userId: _u, ...rest }) => rest),
        foodRequests: requested.map(({ userId: _u, ...rest }) => rest),
        foodReports: reported.map(({ userId: _u, ...rest }) => rest),
        mealCorrections: corrections.map(({ userId: _u, ...rest }) => rest),
      },
      200,
      { "Content-Disposition": 'attachment; filename="ripe-export.json"' }
    );
  });

  // --- Sync -----------------------------------------------------------------

  app.post("/v1/sync/push", requireUser, bodyLimit({ maxSize: 8 * 1024 * 1024 }), async (c) => {
    const { changes } = await readJson(c, SyncPushSchema);
    const applied = await sync.push(c.get("userId"), changes);
    return c.json<SyncPushResponse>({ applied });
  });

  app.get("/v1/sync/pull", requireUser, async (c) => {
    const cursor = Math.max(0, Number(c.req.query("cursor") ?? 0) || 0);
    const limit = Math.min(MAX_SYNC_BATCH, Math.max(1, Number(c.req.query("limit") ?? MAX_SYNC_BATCH) || MAX_SYNC_BATCH));
    return c.json<SyncPullResponse>(await sync.pull(c.get("userId"), cursor, limit));
  });

  // --- Meal analysis --------------------------------------------------------

  app.post(
    "/v1/analyze/photo",
    requireUser,
    bodyLimit({ maxSize: MAX_PHOTO_BYTES + 64 * 1024 }),
    async (c) => {
      const userId = c.get("userId");
      aiLimit(userId);
      await subscriptions.assertAllowance(userId, "photo");
      await subscriptions.chargeModelCall(userId);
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
      // Analysed first: a photo with no food (`not_food`) isn't stored or counted.
      const analysis = await foods.analyzePhoto({ data: bytes, mediaType }, personal);
      const photoId = await photos.save(userId, bytes, mediaType);
      await subscriptions.recordUse(userId, "photo");
      return c.json<PhotoAnalysis>({ ...analysis, photoId });
    }
  );

  app.post("/v1/analyze/text", requireUser, async (c) => {
    const userId = c.get("userId");
    const { description, personal } = await readJson(c, TextSchema);
    const status = await subscriptions.status(userId);
    return c.json<MealAnalysis>(
      await foods.analyzeText(description, personal, {
        allowModel: status.isPro || Boolean(status.freeForAll),
        beforeModelCall: () => beforeModelCall(userId),
      }),
    );
  });

  app.post("/v1/analyze/correct", requireUser, async (c) => {
    const { items, correction, photoId } = await readJson(c, CorrectionSchema);
    const userId = c.get("userId");
    const status = await subscriptions.status(userId);
    const stored = photoId ? await photos.load(userId, photoId) : null;
    const image =
      stored && isSupportedImage(stored.contentType)
        ? { data: new Uint8Array(stored.bytes), mediaType: stored.contentType }
        : undefined;
    const { analysis, method, items: result } = await foods.analyzeCorrection(items, correction, {
      image,
      allowModel: status.isPro || Boolean(status.freeForAll),
      beforeModelCall: () => beforeModelCall(userId),
    });
    // Logged against what was recognized, to measure recognition accuracy.
    await db
      .insert(mealCorrections)
      .values({
        userId,
        photoId: stored ? photoId : null,
        original: items,
        correction,
        result: result.map(({ name, grams }) => ({ name, grams })),
        method,
      })
      .catch((error: unknown) => { console.error("[corrections] log failed", error); });
    return c.json<MealAnalysis>(analysis);
  });

  app.post("/v1/analyze/label", requireUser, async (c) => {
    const { label, personal } = await readJson(c, LabelSchema);
    return c.json<MealAnalysis>(await foods.analyzeLabel(label, personal));
  });

  // --- Foods ----------------------------------------------------------------

  app.post("/v1/foods/requests", requireUser, async (c) => {
    const { name, note } = await readJson(c, FoodRequestSchema);
    foodRequestLimit(c.get("userId"));
    await db.insert(foodRequests).values({ userId: c.get("userId"), name, note: note || null });
    return c.body(null, 204);
  });

  app.post("/v1/foods/reports", requireUser, async (c) => {
    const { food, issue, note } = await readJson(c, FoodReportSchema);
    const userId = c.get("userId");
    foodReportLimit(userId);
    await db.insert(foodReports).values({
      userId,
      foodSource: food.source,
      foodId: String(food.id),
      foodName: food.name,
      issue,
      note: note || null,
    });
    return c.body(null, 204);
  });

  // --- Feedback -------------------------------------------------------------

  app.post("/v1/feedback", requireUser, async (c) => {
    const body = await readJson(c, FeedbackSchema);
    feedbackLimit(c.get("userId"));
    await db.insert(feedback).values({ userId: c.get("userId"), ...body });
    return c.body(null, 204);
  });

  app.get("/v1/foods/barcode/:code", requireUser, async (c) => {
    const locale = c.req.query("locale") ?? "en-US";
    return c.json<BarcodeResponse>({ product: await foods.barcode(c.req.param("code"), locale) });
  });

  // --- Plans ----------------------------------------------------------------

  // Plans come from the rules engines, no model (ADR 0005). Use is still
  // counted: it shows demand while what Pro includes is decided.
  app.post("/v1/plans/meal", requireUser, async (c) => {
    const userId = c.get("userId");
    planLimit(userId);
    const options = await readJson(c, MealPlanSchema);
    refuseGatedPlan(options.profile);
    const plan = generateMealPlan(options);
    await subscriptions.recordUse(userId, "plan");
    return c.json<MealPlanResponse>({ plan });
  });

  // Rules-made, so no model limit: swapping is meant to be tapped freely.
  app.post("/v1/plans/meal/swap", requireUser, async (c) => {
    const request = await readJson(c, MealSwapSchema);
    return c.json<MealSwapResponse>({ alternatives: suggestMealSwaps(request) });
  });

  // Prebuilt or cached for everyone: only a recipe (or translation) not written yet requires Pro/freeForAll (ISS-100).
  app.post("/v1/plans/meal/recipe", requireUser, async (c) => {
    const request = await readJson(c, MealRecipeSchema);
    const userId = c.get("userId");
    const status = await subscriptions.status(userId);
    const recipe = await recipes.recipe(request, {
      allowModel: status.isPro || Boolean(status.freeForAll),
      beforeModelCall: () => beforeModelCall(userId),
    });
    return c.json<MealRecipeResponse>({ recipe });
  });

  // Synthesizes 3-6 repeated home recipes into one 60-90 min parallel Sunday batch-prep schedule (ISS-085, ISS-100).
  app.post("/v1/plans/prep/batch", requireUser, async (c) => {
    const request = await readJson(c, BatchPrepSchema);
    const userId = c.get("userId");
    const status = await subscriptions.status(userId);
    const timeline = await recipes.batchPrep(request, {
      allowModel: status.isPro || Boolean(status.freeForAll),
      beforeModelCall: () => beforeModelCall(userId),
    });
    return c.json<BatchPrepResponse>({ timeline });
  });

  // Generates a craving-matched, budget- and allergy-safe Indian recipe scaled within ±5% (ISS-083).
  app.post("/v1/recipes/craving", requireUser, async (c) => {
    const userId = c.get("userId");
    const request = await readJson(c, RecipeCravingSchema);
    const status = await subscriptions.status(userId);
    const result = await recipes.cravingRecipe(request, {
      allowModel: status.isPro || Boolean(status.freeForAll),
      beforeModelCall: () => beforeModelCall(userId),
    });
    return c.json<RecipeCatalogResponse>(result);
  });

  // Extracts and scales a recipe from a YouTube/Reels/Blog URL or pasted transcript/caption (ISS-083).
  app.post("/v1/recipes/import-url", requireUser, async (c) => {
    const userId = c.get("userId");
    const request = await readJson(c, RecipeImportUrlSchema);
    const status = await subscriptions.status(userId);
    const result = await recipes.importRecipeFromUrl(request, {
      allowModel: status.isPro || Boolean(status.freeForAll),
      beforeModelCall: () => beforeModelCall(userId),
    });
    return c.json<RecipeCatalogResponse>(result);
  });

  // Records a user rating and promotes to community_verified at >= 3 ratings averaging >= 4.0 (ISS-083).
  app.post("/v1/recipes/rate", requireUser, async (c) => {
    const request = await readJson(c, RecipeRateSchema);
    const result = await recipes.rateRecipe(request);
    return c.json<RecipeRateResponse>(result);
  });

  // Parses unstructured dietary/kitchen preference notes into solver constraints (ISS-081).
  app.post("/v1/plans/constraints/parse", requireUser, async (c) => {
    const userId = c.get("userId");
    const { note, isIndianRegion = true } = await readJson(c, ParsePlanConstraintsSchema);
    const deterministic = parsePlanConstraintNote(note, isIndianRegion);
    const status = await subscriptions.status(userId);
    if (!status.isPro && !status.freeForAll) {
      return c.json<ParsePlanConstraintsResponse>(deterministic);
    }
    try {
      await beforeModelCall(userId);
      const parsed = await ai.json(planConstraintsPrompt(note, isIndianRegion), {
        schema: PLAN_CONSTRAINTS_SCHEMA,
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

  app.post("/v1/plans/workout", requireUser, async (c) => {
    const userId = c.get("userId");
    planLimit(userId);
    const options = await readJson(c, WorkoutPlanSchema);
    refuseGatedPlan(options.profile);
    const plan = generateWorkoutPlan(options);
    await subscriptions.recordUse(userId, "plan");
    return c.json<WorkoutPlanResponse>({ plan });
  });

  // Parses unstructured workout pain/time notes into swap/injury triggers & form cues (ISS-098).
  app.post("/v1/plans/workout/constraints/parse", requireUser, async (c) => {
    const userId = c.get("userId");
    const { note, currentExercise, language = "en" } = await readJson(c, ParseWorkoutConstraintsSchema);
    const deterministic = parseWorkoutConstraintNote(note, currentExercise);
    const status = await subscriptions.status(userId);
    if (!status.isPro && !status.freeForAll) {
      return c.json<ParseWorkoutConstraintsResponse>(deterministic);
    }
    try {
      await beforeModelCall(userId);
      const parsed = await ai.json(workoutConstraintsPrompt(note, currentExercise, language), {
        schema: WORKOUT_CONSTRAINTS_SCHEMA,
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

  /** Voice-first Gym Logger: parses messy brain-dump speech into structured workout JSON. */
  app.post("/v1/workout/voice/parse", requireUser, async (c) => {
    const userId = c.get("userId");
    const requestBody = await readJson(c, VoiceWorkoutParseSchema);
    const deterministic = parseVoiceWorkoutTranscript(requestBody);
    const status = await subscriptions.status(userId);
    if (!status.isPro && !status.freeForAll) {
      return c.json<VoiceWorkoutParseResponse>(deterministic);
    }

    const workoutDate = requestBody.workout_date ?? deterministic.workout_date;
    const recentExercises = requestBody.recent_exercises ?? [];
    const exerciseAliases = requestBody.exercise_aliases ?? {};

    try {
      await beforeModelCall(userId);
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
        { schema: VOICE_WORKOUT_SCHEMA },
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

  /** Explains deterministic weekly check-in numbers without altering targets (ISS-077). */
  app.post("/v1/nutrition/checkin/narrate", requireUser, async (c) => {
    const userId = c.get("userId");
    const { summary, language = "en" } = await readJson(c, CheckInNarrateSchema);
    const status = await subscriptions.status(userId);
    if (!status.isPro && !status.freeForAll) {
      return c.json<CheckInNarrateResponse>({
        narrative: fallbackCheckInNarrative(summary, language),
        generatedByModel: false,
      });
    }
    try {
      await beforeModelCall(userId);
      const raw = await ai.json(checkInNarrativePrompt(summary, language), {
        schema: CHECK_IN_NARRATIVE_SCHEMA,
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
      narrative: fallbackCheckInNarrative(summary, language),
      generatedByModel: false,
    });
  });

  // --- Subscription ---------------------------------------------------------

  app.get("/v1/subscription", requireUser, async (c) =>
    c.json<SubscriptionStatus>(await subscriptions.status(c.get("userId")))
  );

  /** The app calls this right after a purchase or restore. */
  app.post("/v1/subscription/refresh", requireUser, async (c) => {
    const userId = c.get("userId");
    refreshLimit(userId);
    return c.json<SubscriptionStatus>(await subscriptions.refreshAndGetStatus(userId));
  });

  app.post("/v1/webhooks/revenuecat", async (c) => {
    const expected = deps.revenueCatWebhookAuth;
    if (!expected) throw new ApiError("not_found", "No such endpoint");
    if (!safeEqual(c.req.header("Authorization") ?? "", expected)) {
      throw new ApiError("unauthorized", "Bad webhook authorization");
    }
    await subscriptions.handleWebhook(await c.req.json().catch(() => null));
    return c.body(null, 200);
  });

  // --- Photos ---------------------------------------------------------------

  app.get("/v1/photos/:id", requireUser, async (c) => {
    const photo = await photos.load(c.get("userId"), c.req.param("id"));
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

function bearer(header: string | undefined): string | null {
  const match = header ? /^Bearer\s+(.+)$/i.exec(header) : null;
  return match?.[1] ?? null;
}

function clientIp(forwardedFor?: string, cloudflare?: string): string {
  return cloudflare ?? forwardedFor?.split(",")[0]?.trim() ?? "unknown";
}

function fallbackCheckInNarrative(
  summary: z.infer<typeof CheckInNarrateSchema>["summary"],
  language: "en" | "hi"
): string {
  if (summary.status === "insufficient_data") {
    return language === "hi"
      ? `आपका दैनिक लक्ष्य ${summary.new_daily_targets.kcal} kcal (${summary.new_daily_targets.protein_g}g प्रोटीन) पर स्थिर है। सटीक कैलिब्रेशन के लिए नियमित रूप से वजन और पूरे दिन का भोजन लॉग करें।`
      : `Holding your daily target steady at ${summary.new_daily_targets.kcal} kcal (${summary.new_daily_targets.protein_g}g protein) until enough weigh-ins and complete food logs are recorded.`;
  }
  return language === "hi"
    ? `आपका ट्रेंड वजन ${summary.trend_weight_kg} kg है और साप्ताहिक गति ${summary.weekly_rate_kg} kg/सप्ताह रही। आपका TDEE ${summary.previous_tdee} से ${summary.new_tdee} kcal अपडेट हुआ है, और नया लक्ष्य ${summary.new_daily_targets.kcal} kcal (${summary.new_daily_targets.protein_g}g प्रोटीन) है।`
    : `Your trend weight is ${summary.trend_weight_kg} kg (${summary.weekly_rate_kg} kg/wk vs ${summary.goal_rate_kg} kg/wk goal). Your estimated burn updated from ${summary.previous_tdee} to ${summary.new_tdee} kcal, setting your target to ${summary.new_daily_targets.kcal} kcal (${summary.new_daily_targets.protein_g}g protein).`;
}

const VALID_VOICE_SET_TYPES = new Set<VoiceWorkoutSetType>(["warmup", "working", "dropset", "failure"]);

function normalizeModelVoiceWorkout(
  raw: unknown,
  context: {
    fallbackDate: string;
    preferredUnit: "kg" | "lbs";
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
    for (let i = 0; i < setsRaw.length; i++) {
      const s = setsRaw[i];
      if (!s || typeof s !== "object") continue;
      const sr = s as Record<string, unknown>;
      const setType: VoiceWorkoutSetType =
        typeof sr.set_type === "string" && VALID_VOICE_SET_TYPES.has(sr.set_type as VoiceWorkoutSetType)
          ? (sr.set_type as VoiceWorkoutSetType)
          : "working";
      const weight =
        typeof sr.weight === "number" && Number.isFinite(sr.weight) && sr.weight >= 0
          ? Math.min(1500, Math.round(sr.weight * 10) / 10)
          : 0;
      const unit: "kg" | "lbs" = sr.unit === "lbs" || sr.unit === "kg" ? sr.unit : context.preferredUnit;
      const reps =
        typeof sr.reps === "number" && Number.isFinite(sr.reps) && sr.reps > 0
          ? Math.min(500, Math.round(sr.reps))
          : 1;
      const rpe =
        typeof sr.rpe === "number" && Number.isFinite(sr.rpe) && sr.rpe >= 5 && sr.rpe <= 10
          ? Math.round(sr.rpe * 10) / 10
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
