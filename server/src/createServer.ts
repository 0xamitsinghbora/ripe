import path from "node:path";
import type { SkuId } from "../../shared/pricing/catalog";
import { getAiContext } from "./ai/context";
import { createGemini } from "./ai/gemini";
import {
  DEFAULT_MODEL,
  DEFAULT_PHOTO_MEDIA_RESOLUTION,
  DEFAULT_TEXT_THINKING,
  photoModel,
  type Ai,
} from "./ai/model";
import { createApp } from "./app";
import { createAuth } from "./auth/auth";
import { createHmacAttestationVerifier } from "./auth/attestation";
import { openDb } from "./db/client";
import { getProductionAuthWarnings, type ServerEnv } from "./env";
import loadFoodStore from "./food/fdc/loadStore";
import { loadIndiaStore } from "./food/india/indiaStore";
import { loadRecipeLibrary, RECIPE_LIBRARY_FILE } from "./plans/recipes/recipeLibrary";
import { createLookupCache } from "./services/cache";
import { createServerAnalytics } from "./services/analytics";
import { recordAiUsage, setEveryonePro } from "./services/entitlements";
import { createFoodService } from "./services/foods";
import { startBackgroundMaintenance } from "./services/maintenance";
import { createPhotoStore } from "./services/photos";
import { createProgressPhotoStore } from "./services/progressPhotos";
import type { FetchRecipePage } from "./services/recipes";
import { createServerSentry } from "./services/sentry";
import { createValkeyClient } from "./services/valkey";
import { createOtaAssetStore } from "./updates/assetStore";
import { createOtaUpdateService } from "./updates/service";
import { loadOtaSignerFromConfig } from "./updates/signing";

/**
 * Loads the data and builds the API app. `models` replaces Gemini (the e2e
 * server passes scripted ones); left out, the models come from the env.
 * `outbound` replaces network reads that don't go through global fetch.
 */
export async function createServer(
  env: ServerEnv,
  models?: { ai: Ai; photoAi: Ai; label: string },
  outbound?: { fetchRecipePage?: FetchRecipePage },
) {
  setEveryonePro(env.EVERYONE_PRO ?? true);
  const { db, close: closeDb } = await openDb(env.DATABASE_URL ?? "", {
    runMigrations: env.RUN_MIGRATIONS_ON_BOOT,
    max: env.DATABASE_POOL_MAX,
    prepare: env.DATABASE_PREPARE,
  });
  const valkeyHandle = await createValkeyClient(env.VALKEY_URL);
  const valkey = valkeyHandle?.client ?? null;

  const { store } = await loadFoodStore(env.paths.food);
  const india = await loadIndiaStore(env.paths.food);
  const recipeLibrary = await loadRecipeLibrary(path.join(env.paths.recipes, RECIPE_LIBRARY_FILE));

  const aiModel = env.AI_MODEL ?? DEFAULT_MODEL;
  // Meal photos may use a stronger model than text.
  const aiPhotoModel = photoModel(env);
  const analytics = createServerAnalytics({
    apiKey: env.POSTHOG_API_KEY,
    host: env.POSTHOG_HOST,
    disabled: env.NODE_ENV === "test",
    // The app sends its id only while "Share how I use the app" is on. Payment
    // webhooks and deleted accounts have none.
    hasConsent: () => getAiContext()?.distinctId !== undefined,
  });
  const sentry = createServerSentry({
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT ?? env.NODE_ENV,
    tracesSampleRate: env.SENTRY_TRACES_SAMPLE_RATE ?? 0.1,
    disabled: env.NODE_ENV === "test",
  });
  const recordModelUsage = (
    fallbackEndpoint: string,
    model: string,
    usage: { inputTokens: number; outputTokens: number; thinkingTokens: number },
  ) => {
    const ctx = getAiContext();
    const endpoint = ctx?.endpoint ?? fallbackEndpoint;
    const distinctId = ctx?.userId || ctx?.distinctId || "server";
    analytics.capture(distinctId, "ai_call_completed", {
      endpoint,
      model,
      input_tokens: usage.inputTokens,
      output_tokens: usage.outputTokens,
      thinking_tokens: usage.thinkingTokens,
    });
    void recordAiUsage({
      db,
      valkey,
      userId: ctx?.userId,
      endpoint,
      model,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      thinkingTokens: usage.thinkingTokens,
    });
  };
  const recordModelError = (fallbackEndpoint: string, model: string, errorCode: string) => {
    const ctx = getAiContext();
    const endpoint = ctx?.endpoint ?? fallbackEndpoint;
    const distinctId = ctx?.userId || ctx?.distinctId || "server";
    analytics.capture(distinctId, "ai_call_failed", {
      endpoint,
      model,
      error_code: errorCode,
    });
  };
  const ai =
    models?.ai ??
    createGemini({
      apiKey: env.GEMINI_API_KEY,
      model: aiModel,
      thinking: env.AI_THINKING ?? DEFAULT_TEXT_THINKING,
      explicitCache: env.NODE_ENV === "production",
      onUsage: (usage) => {
        recordModelUsage("text", aiModel, usage);
      },
      onError: ({ errorCode }) => {
        recordModelError("text", aiModel, errorCode);
      },
    });
  const photoAi =
    models?.photoAi ??
    createGemini({
      apiKey: env.GEMINI_API_KEY,
      model: aiPhotoModel,
      thinking: env.AI_PHOTO_THINKING,
      mediaResolution: env.AI_PHOTO_MEDIA_RESOLUTION ?? DEFAULT_PHOTO_MEDIA_RESOLUTION,
      explicitCache: env.NODE_ENV === "production",
      onUsage: (usage) => {
        recordModelUsage("photo", aiPhotoModel, usage);
      },
      onError: ({ errorCode }) => {
        recordModelError("photo", aiPhotoModel, errorCode);
      },
    });

  const appleBundleId = env.APPLE_APP_BUNDLE_ID ?? "com.ripe.app";
  const appleOAuth = Boolean(env.APPLE_CLIENT_ID && env.APPLE_CLIENT_SECRET);
  const googleOAuth = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  for (const warning of getProductionAuthWarnings(env)) {
    console.warn(`[auth:config] ${warning}`);
  }

  const auth = createAuth({
    db,
    valkey,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    resendApiKey: env.RESEND_API_KEY,
    emailFrom: env.EMAIL_FROM,
    allowLocalOtpFallback: env.NODE_ENV !== "production",
    apple: {
      clientId: env.APPLE_CLIENT_ID || appleBundleId,
      ...(env.APPLE_CLIENT_SECRET ? { clientSecret: env.APPLE_CLIENT_SECRET } : {}),
      appBundleIdentifier: appleBundleId,
    },
    google:
      env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
        ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET }
        : undefined,
    onUserCreated: (created) => {
      const region = created.region ?? undefined;
      analytics.identify(created.id, region ? { country: region } : {});
      analytics.capture(created.id, "user_signed_up", region ? { region } : {});
    },
  });

  const s3Config =
    env.PHOTO_STORAGE === "s3" && env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY
      ? {
          endpoint: env.S3_ENDPOINT,
          publicEndpoint: env.S3_PUBLIC_ENDPOINT,
          region: env.S3_REGION ?? "auto",
          bucket: env.S3_BUCKET,
          accessKeyId: env.S3_ACCESS_KEY_ID,
          secretAccessKey: env.S3_SECRET_ACCESS_KEY,
          forcePathStyle: env.S3_FORCE_PATH_STYLE ?? Boolean(env.S3_ENDPOINT),
        }
      : undefined;

  const cache = createLookupCache(db, valkey);
  const photoStore = createPhotoStore({
    db,
    directory: env.PHOTO_STORAGE === "disk" ? env.paths.photos : undefined,
    s3: s3Config,
  });
  const progressPhotoStore = createProgressPhotoStore({
    db,
    directory: env.PHOTO_STORAGE === "disk" ? env.paths.progressPhotos : undefined,
    s3:
      env.PHOTO_STORAGE === "s3" &&
      env.S3_PROGRESS_BUCKET &&
      env.S3_ACCESS_KEY_ID &&
      env.S3_SECRET_ACCESS_KEY
        ? {
            endpoint: env.S3_ENDPOINT,
            region: env.S3_REGION ?? "auto",
            bucket: env.S3_PROGRESS_BUCKET,
            accessKeyId: env.S3_ACCESS_KEY_ID,
            secretAccessKey: env.S3_SECRET_ACCESS_KEY,
            forcePathStyle: env.S3_FORCE_PATH_STYLE ?? Boolean(env.S3_ENDPOINT),
          }
        : undefined,
  });
  const ota = env.OTA_ENABLED
    ? createOtaUpdateService({
        db,
        valkey,
        assetStore: createOtaAssetStore({
          db,
          directory: env.PHOTO_STORAGE === "disk" ? env.paths.ota : undefined,
          s3:
            env.PHOTO_STORAGE === "s3" &&
            env.S3_OTA_BUCKET &&
            env.S3_ACCESS_KEY_ID &&
            env.S3_SECRET_ACCESS_KEY
              ? {
                  endpoint: env.S3_ENDPOINT,
                  region: env.S3_REGION ?? "auto",
                  bucket: env.S3_OTA_BUCKET,
                  accessKeyId: env.S3_ACCESS_KEY_ID,
                  secretAccessKey: env.S3_SECRET_ACCESS_KEY,
                  forcePathStyle: env.S3_FORCE_PATH_STYLE ?? Boolean(env.S3_ENDPOINT),
                }
              : undefined,
        }),
        signer: await loadOtaSignerFromConfig({
          privateKey: env.OTA_SIGNING_PRIVATE_KEY,
          privateKeyPath: env.OTA_SIGNING_PRIVATE_KEY_PATH,
          keyid: env.OTA_SIGNING_KEY_ID,
        }),
        publicAssetBaseUrl: env.OTA_ASSET_PUBLIC_URL,
        publishToken: env.OTA_PUBLISH_TOKEN,
      })
    : undefined;
  const maintenance =
    env.NODE_ENV !== "test"
      ? startBackgroundMaintenance({ db, valkey, photos: photoStore })
      : null;

  const foods = createFoodService({
    store,
    india,
    ai,
    photoAi,
    scalePortions: env.PHOTO_SCALE_PORTIONS,
    twoPassPhotoResolution: !env.AI_PHOTO_MEDIA_RESOLUTION,
    cache,
  });
  // Pre-warm the contiguous Float32Array semantic index at boot so the first user miss never stalls.
  if (env.NODE_ENV !== "test") {
    foods.warmSemanticIndex();
  }

  const app = createApp({
    db,
    ai,
    auth,
    valkey,
    authRequired: env.AUTH_REQUIRED,
    igWatchEnabled: env.IG_WATCH_ENABLED,
    authSecret: env.BETTER_AUTH_SECRET,
    authProviders: {
      appleOAuth,
      googleOAuth,
      appleNativeBundleId: appleBundleId,
    },
    corsOrigins: [
      ...env.CORS_ORIGINS,
      ...(function () {
        try {
          return [new URL(env.BETTER_AUTH_URL).origin];
        } catch {
          return [];
        }
      })(),
    ],
    attestationVerifier: env.APP_ATTEST_SECRET
      ? createHmacAttestationVerifier(env.APP_ATTEST_SECRET, { valkey })
      : undefined,
    globalDailyAiLimit: env.AI_DAILY_GLOBAL_LIMIT,
    webhookSecrets: {
      revenuecat: env.REVENUECAT_WEBHOOK_AUTH,
      stripe: env.STRIPE_WEBHOOK_SECRET,
      razorpay: env.RAZORPAY_WEBHOOK_SECRET,
    },
    billing: {
      revenuecatWebhookAuth: env.REVENUECAT_WEBHOOK_AUTH,
      revenuecatApiKey: env.REVENUECAT_SECRET_API_KEY,
      stripeSecretKey: env.STRIPE_SECRET_KEY,
      stripeWebhookSecret: env.STRIPE_WEBHOOK_SECRET,
      stripePriceMap: parseStripePriceMap(env.STRIPE_PRICE_MAP_JSON),
      razorpayKeyId: env.RAZORPAY_KEY_ID,
      razorpayKeySecret: env.RAZORPAY_KEY_SECRET,
      razorpayWebhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
      returnUrl: env.BILLING_RETURN_URL,
    },
    minAppVersion: env.MIN_APP_VERSION,
    trustedProxy: env.TRUSTED_PROXY,
    foods,
    cache,
    recipeLibrary,
    photos: photoStore,
    progressPhotos: progressPhotoStore,
    ota,
    analytics,
    sentry,
    logRequests: env.NODE_ENV !== "test",
    productionLogs: env.NODE_ENV === "production",
    fetchRecipePage: outbound?.fetchRecipePage,
    resendApiKey: env.RESEND_API_KEY,
    emailFrom: env.EMAIL_FROM,
    mcp: {
      enabled: env.MCP_ENABLED,
      accessMode: env.MCP_ACCESS_MODE,
      publicBaseUrl: env.MCP_PUBLIC_BASE_URL ?? env.BETTER_AUTH_URL,
      freeWeeklyLogs: env.MCP_FREE_WEEKLY_LOGS,
      freeTrialDays: env.MCP_FREE_TRIAL_DAYS,
      allowedOauthRedirects: env.MCP_ALLOWED_OAUTH_REDIRECTS,
      dcrAllowedHosts: env.MCP_DCR_ALLOWED_HOSTS,
      allowedReturnOrigins: env.MCP_ALLOWED_RETURN_ORIGINS,
      iosStoreUrl: env.RIPE_IOS_STORE_URL,
      androidStoreUrl: env.RIPE_ANDROID_STORE_URL,
      allowLocalhost: env.NODE_ENV !== "production",
    },
  });

  const modelLabel = models?.label ?? `gemini/${aiModel}, photos gemini/${aiPhotoModel}`;
  const cacheLabel = valkeyHandle ? "valkey+postgres" : "postgres";
  const photoLabel = env.PHOTO_STORAGE;
  const otaLabel = ota ? `, ota=signed(${ota.signer.keyid})` : "";
  const plansLabel = env.EVERYONE_PRO === false ? "" : ", everyone on Pro";
  const summary = `${cacheLabel}, photos=${photoLabel}${otaLabel}, ${store.foodCount} FDC + ${india.size} Indian foods, ${recipeLibrary.size} prebuilt recipes, model ${modelLabel}${plansLabel}`;

  async function close() {
    await maintenance?.stop();
    await analytics.shutdown();
    await sentry.close();
    await valkeyHandle?.close();
    await closeDb();
  }

  return { app, close, summary };
}

function parseStripePriceMap(raw: string | undefined): Partial<Record<SkuId, string>> | undefined {
  if (!raw) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
    const out: Partial<Record<SkuId, string>> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "string" && v) {
        out[k as SkuId] = v;
      }
    }
    return out;
  } catch {
    return undefined;
  }
}
