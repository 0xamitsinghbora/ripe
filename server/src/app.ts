import { Hono, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { logger } from "hono/logger";
import { z } from "zod";
import type {
  AuthResponse,
  BarcodeResponse,
  EmailVerifyResponse,
  SignInResponse,
  MealAnalysis,
  MealPlanResponse,
  MealRecipeResponse,
  MealSwapResponse,
  PhotoAnalysis,
  SubscriptionStatus,
  SyncPullResponse,
  SyncPushResponse,
  WorkoutPlanResponse,
} from "../../shared/api";
import type { ProfileData } from "../../shared/domain";
import { FEEDBACK_CATEGORIES } from "../../shared/api";
import { KITCHEN_APPLIANCES } from "../../shared/domain";
import { SUPPORTED_IMAGE_TYPES, type Ai, type SupportedImageType } from "./ai/model";
import { revokeRefreshToken, rotateRefreshToken, safeEqual, verifyAccessToken } from "./auth/tokens";
import type { Db } from "./db/client";
import { feedback, foodRequests } from "./db/schema";
import { ApiError, errorHandler, readJson } from "./http";
import { generateMealPlan, suggestMealSwaps } from "./plans/mealPlan";
import { generateMealRecipe, mealRecipeCacheKey } from "./plans/mealRecipe";
import { generateWorkoutPlan } from "./plans/workoutPlan";
import { createRateLimiter } from "./rateLimit";
import type { AccountService } from "./services/accounts";
import type { LookupCache } from "./services/cache";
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
  /** The Authorization header RevenueCat's webhook must send. Unset: webhook off. */
  revenueCatWebhookAuth?: string;
  /** Log each request. Off in tests. */
  logRequests?: boolean;
  /** "rules" makes every plan with the rules engines, never the model. Default "model". */
  planEngine?: "rules" | "model";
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

const TextSchema = z.object({ description: z.string().trim().min(1).max(2000) });
const CorrectionSchema = z.object({
  items: z
    .array(z.object({ name: z.string().min(1).max(200), grams: z.number().positive().max(5000) }))
    .max(50),
  correction: z.string().trim().min(1).max(1000),
});
const LabelSchema = z.object({ label: z.string().trim().min(1).max(200) });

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
    "none", "vegetarian", "veg", "vegan", "eggetarian", "jain", "pescatarian", "halal", "kosher",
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

/** Recipes don't go stale; a month bounds what an older prompt left behind. */
const RECIPE_CACHE_MS = 30 * 24 * 60 * 60 * 1000;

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
  sessionMinutes: z.number().int().min(20).max(120).optional(),
  variant: z.number().int().min(0).max(1_000_000).optional(),
});

// --- App ------------------------------------------------------------------------

export function createApp(deps: AppDeps) {
  const { accounts, foods, photos, sync, subscriptions, ai, db, jwtSecret, cache } = deps;

  // Per-user limits on the expensive (model-backed) endpoints, and per-IP on sign-up.
  const aiLimit = createRateLimiter({ limit: 30, windowMs: 60 * 60 * 1000 });
  // Rules-engine plans cost no model call: an ordinary limit, apart from the photo budget.
  const rulesPlanLimit = createRateLimiter({ limit: 60, windowMs: 60 * 60 * 1000 });
  const planLimit = (userId: string) => {
    if (deps.planEngine === "rules") rulesPlanLimit(userId);
    else aiLimit(userId);
  };
  const guestLimit = createRateLimiter({ limit: 20, windowMs: 60 * 60 * 1000 });
  const signInLimit = createRateLimiter({ limit: 30, windowMs: 60 * 60 * 1000 });
  const foodRequestLimit = createRateLimiter({ limit: 30, windowMs: 24 * 60 * 60 * 1000 });
  const feedbackLimit = createRateLimiter({ limit: 20, windowMs: 24 * 60 * 60 * 1000 });
  // Each refresh is a RevenueCat API call.
  const refreshLimit = createRateLimiter({ limit: 20, windowMs: 60 * 60 * 1000 });

  const app = new Hono<AppEnv>();
  app.onError(errorHandler);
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

  app.get("/health", (c) => c.json({ status: "ok" }));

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
      const form = await c.req.formData().catch(() => {
        throw new ApiError("bad_request", "Expected multipart form data");
      });
      const photo = form.get("photo");
      if (!(photo instanceof File) || !isSupportedImage(photo.type)) {
        throw new ApiError("bad_request", "Field 'photo' must be a JPEG, PNG, GIF or WebP image");
      }
      const mediaType = photo.type;
      const bytes = new Uint8Array(await photo.arrayBuffer());
      const photoId = await photos.save(userId, bytes, mediaType);
      const analysis = await foods.analyzePhoto({ data: bytes, mediaType });
      await subscriptions.recordUse(userId, "photo");
      return c.json<PhotoAnalysis>({ ...analysis, photoId });
    }
  );

  app.post("/v1/analyze/text", requireUser, async (c) => {
    const { description } = await readJson(c, TextSchema);
    return c.json<MealAnalysis>(await foods.analyzeText(description));
  });

  app.post("/v1/analyze/correct", requireUser, async (c) => {
    const { items, correction } = await readJson(c, CorrectionSchema);
    return c.json<MealAnalysis>(await foods.analyzeCorrection(items, correction));
  });

  app.post("/v1/analyze/label", requireUser, async (c) => {
    const { label } = await readJson(c, LabelSchema);
    return c.json<MealAnalysis>(await foods.analyzeLabel(label));
  });

  // --- Foods ----------------------------------------------------------------

  app.post("/v1/foods/requests", requireUser, async (c) => {
    const { name, note } = await readJson(c, FoodRequestSchema);
    foodRequestLimit(c.get("userId"));
    await db.insert(foodRequests).values({ userId: c.get("userId"), name, note: note || null });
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

  // Free accounts past today's allowance still get a plan, from the rules
  // engine instead of the model, so nobody is left without one.
  const planModel = async (userId: string) =>
    deps.planEngine !== "rules" && (await subscriptions.hasAllowance(userId, "plan")) ? ai : templatesOnly;

  app.post("/v1/plans/meal", requireUser, async (c) => {
    const userId = c.get("userId");
    planLimit(userId);
    const options = await readJson(c, MealPlanSchema);
    const planAi = await planModel(userId);
    const plan = await generateMealPlan(planAi, options);
    await subscriptions.recordUse(userId, "plan");
    return c.json<MealPlanResponse>({ plan });
  });

  // Rules-made, so no model limit: swapping is meant to be tapped freely.
  app.post("/v1/plans/meal/swap", requireUser, async (c) => {
    const request = await readJson(c, MealSwapSchema);
    return c.json<MealSwapResponse>({ alternatives: suggestMealSwaps(request) });
  });

  // Model-written, but cached for everyone: only a recipe not written yet counts against the limit.
  app.post("/v1/plans/meal/recipe", requireUser, async (c) => {
    const request = await readJson(c, MealRecipeSchema);
    const key = mealRecipeCacheKey(request);
    const cached = await cache.get<MealRecipeResponse["recipe"]>(key, RECIPE_CACHE_MS);
    if (cached) return c.json<MealRecipeResponse>({ recipe: cached });
    aiLimit(c.get("userId"));
    const recipe = await generateMealRecipe(ai, request);
    await cache.set(key, recipe);
    return c.json<MealRecipeResponse>({ recipe });
  });

  app.post("/v1/plans/workout", requireUser, async (c) => {
    const userId = c.get("userId");
    planLimit(userId);
    const options = await readJson(c, WorkoutPlanSchema);
    const planAi = await planModel(userId);
    const plan = await generateWorkoutPlan(planAi, options);
    await subscriptions.recordUse(userId, "plan");
    return c.json<WorkoutPlanResponse>({ plan });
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

/** Stands in for the model so the plan generators fall back to their rules engines. */
const templatesOnly: Ai = {
  json: () => Promise.reject(new ApiError("ai_unavailable", "Free plans use templates")),
};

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
