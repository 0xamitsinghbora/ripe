import path from "node:path";
import { serve } from "@hono/node-server";
import { createGemini } from "./ai/gemini";
import { DEFAULT_MODEL, photoModel } from "./ai/model";
import { createApp } from "./app";
import { createMailer } from "./auth/email";
import { createIdTokenVerifier, parseAudiences } from "./auth/idTokens";
import { openDb } from "./db/client";
import { loadEnv } from "./env";
import loadFoodStore from "./food/fdc/loadStore";
import { loadIndiaStore } from "./food/india/indiaStore";
import { loadRecipeLibrary, RECIPE_LIBRARY_FILE } from "./plans/recipes/recipeLibrary";
import { createAccountService } from "./services/accounts";
import { createLookupCache, createRedisClient } from "./services/cache";
import { createFoodService } from "./services/foods";
import { createPhotoStore } from "./services/photos";
import { createSubscriptionService, revenueCatFetcher } from "./services/subscriptions";
import { createSyncService } from "./services/sync";

const env = loadEnv();

// Server errors to Sentry, when SENTRY_DSN is set (unexpected errors only:
// typed ApiErrors are answers, not bugs).
const Sentry = env.SENTRY_DSN ? await import("@sentry/node") : null;
Sentry?.init({ dsn: env.SENTRY_DSN, environment: env.NODE_ENV, tracesSampleRate: 0 });

const { db, close } = await openDb({ databaseUrl: env.DATABASE_URL, pgliteDir: env.paths.pglite });
const { store } = await loadFoodStore(env.paths.food);
const india = await loadIndiaStore(env.paths.food);
const recipeLibrary = await loadRecipeLibrary(path.join(env.paths.recipes, RECIPE_LIBRARY_FILE));
const aiModel = env.AI_MODEL ?? DEFAULT_MODEL;
const ai = createGemini({ apiKey: env.GEMINI_API_KEY, model: aiModel });
// Meal photos may use a stronger model than text (ISS-053).
const aiPhotoModel = photoModel(env);
const photoAi = createGemini({
  apiKey: env.GEMINI_API_KEY,
  model: aiPhotoModel,
  thinking: env.AI_PHOTO_THINKING,
  mediaResolution: env.AI_PHOTO_MEDIA_RESOLUTION,
});

const redis = env.REDIS_URL ? createRedisClient(env.REDIS_URL) : undefined;
const cache = createLookupCache(db, { redis });
const app = createApp({
  db,
  ai,
  minAppVersion: env.MIN_APP_VERSION,
  legalContactEmail: env.LEGAL_CONTACT_EMAIL,
  reportError: Sentry ? (error) => Sentry.captureException(error) : undefined,
  jwtSecret: env.JWT_SECRET,
  accounts: createAccountService({
    db,
    jwtSecret: env.JWT_SECRET,
    mailer: createMailer({ resendApiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM }),
    verifyIdToken: createIdTokenVerifier({
      appleAudiences: parseAudiences(env.APPLE_CLIENT_IDS),
      googleAudiences: parseAudiences(env.GOOGLE_CLIENT_IDS),
    }),
  }),
  foods: createFoodService({ store, india, ai, photoAi, scalePortions: env.PHOTO_SCALE_PORTIONS, cache }),
  cache,
  recipeLibrary,
  photos: createPhotoStore({ db, directory: env.PHOTO_STORAGE === "disk" ? env.paths.photos : undefined }),
  sync: createSyncService(db),
  subscriptions: createSubscriptionService({
    db,
    fetchEntitlement: env.REVENUECAT_SECRET_KEY
      ? revenueCatFetcher({ secretKey: env.REVENUECAT_SECRET_KEY, entitlementId: env.REVENUECAT_ENTITLEMENT })
      : undefined,
    freeAllowance: { photo: env.FREE_PHOTOS_PER_DAY },
    freeForAll: env.FREE_FOR_ALL,
    dailyModelCap: env.AI_DAILY_CAP,
  }),
  revenueCatWebhookAuth: env.REVENUECAT_WEBHOOK_AUTH,
  logRequests: env.NODE_ENV !== "test",
});

const server = serve({ fetch: app.fetch, port: env.PORT, hostname: "0.0.0.0" }, (info) => {
  console.log(
    `[server] Ripe API on http://localhost:${info.port} (${env.DATABASE_URL ? "postgres" : "pglite"}, ${store.foodCount} FDC + ${india.size} Indian foods, ${recipeLibrary.size} prebuilt recipes, model gemini/${aiModel}, photos gemini/${aiPhotoModel})`
  );
});

async function shutdown() {
  server.close();
  await Sentry?.flush(2000);
  await close();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
