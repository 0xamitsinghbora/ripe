import { getConnInfo } from "@hono/node-server/conninfo";
import { sql } from "drizzle-orm";
import { Hono, type Context, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { compress } from "hono/compress";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { DAY_MS, HOUR_MS } from "../../shared/math";
import { EXERCISE_LIBRARY } from "../../shared/planning/exerciseLibrary";
import { coachSystemPrompt, voiceWorkoutSystemPrompt } from "./ai/prompts";
import { menuScanSystemPrompt } from "./ai/menuScan";
import { runWithAiContext, setAiContextUser } from "./ai/context";
import { SUPPORTED_IMAGE_TYPES, type Ai, type SupportedImageType } from "./ai/model";
import type { AppAttestationVerifier } from "./auth/attestation";
import type { RipeAuth } from "./auth/auth";
import { resolveClientIp, type TrustedProxy } from "./clientIp";
import type { Db } from "./db/client";
import { ApiError, errorHandler } from "./http";
import { isLocalDevOrigin } from "./net/devOrigin";
import type { RecipeLibrary } from "./plans/recipes/recipeLibrary";
import { createSharedRateLimiter } from "./rateLimit";
import { registerAuthAndSyncRoutes, resolveOptionalUser, type AuthRoutesDeps } from "./routes/authAndSync";
import { registerCoachingRoutes } from "./routes/coachingRoutes";
import { registerFamilyRoutes } from "./routes/family";
import { registerLegalRoutes } from "./routes/legal";
import { registerMcpRoutes } from "./routes/mcpRoutes";
import { resolveMcpConfig, type McpConfig } from "./mcp/config";
import { registerMealRoutes } from "./routes/mealRoutes";
import { registerPlanRoutes } from "./routes/planRoutes";
import type { AppRouteContext } from "./routes/routeContext";
import { registerSkinRoutes } from "./routes/skinRoutes";
import { registerShareRoutes } from "./routes/shareRoutes";
import { registerUpdatesRoutes } from "./routes/updatesRoutes";
import type { ServerAnalytics } from "./services/analytics";
import type { BillingProviderConfig } from "./services/billing";
import type { LookupCache } from "./services/cache";
import { checkAndConsumeAiQuota, checkGlobalDailyAiBudget, getEveryonePro, getQuotaSnapshot } from "./services/entitlements";
import type { FoodService } from "./services/foods";
import type { PhotoStore } from "./services/photos";
import { createProgressPhotoStore, type ProgressPhotoStore } from "./services/progressPhotos";
import { createRecipeService, type FetchRecipePage } from "./services/recipes";
import { createWorkoutImportService } from "./services/workoutImport";
import { createInstagramWatchService, sweepStaleIgTempFiles } from "./services/instagramWatch";
import type { ServerSentry } from "./services/sentry";
import type { ValkeyClient } from "./services/valkey";
import type { OtaUpdateService } from "./updates/service";

type AppDeps = {
  db: Db;
  ai: Ai;
  foods: FoodService;
  photos: PhotoStore;
  progressPhotos?: ProgressPhotoStore;
  auth: RipeAuth;
  valkey?: ValkeyClient | null;
  authRequired?: boolean;
  authSecret?: string;
  authProviders?: AuthRoutesDeps["authProviders"];
  corsOrigins?: string[];
  attestationVerifier?: AppAttestationVerifier;
  globalDailyAiLimit?: number;
  webhookSecrets?: {
    revenuecat?: string;
    stripe?: string;
    razorpay?: string;
  };
  billing?: BillingProviderConfig;
  billingFetch?: typeof fetch;
  /** Shared key-value cache; recipes are kept here so a meal is written once for everyone. */
  cache: LookupCache;
  /** Recipes written ahead of time for the plan engine's meals; checked before the cache. */
  recipeLibrary?: RecipeLibrary;
  /** Log each request. Off in tests. */
  logRequests?: boolean;
  /** Production mode: log only non-2xx or slow (>=250 ms) requests as JSON, skipping /health. */
  productionLogs?: boolean;
  /** Oldest app version allowed to run (semver); reported by /health. Empty: none. */
  minAppVersion?: string;
  /** Who may tell us the client's IP for rate limits; default: nobody (the socket address). */
  trustedProxy?: TrustedProxy;
  /** Reads recipe pages users link to; defaults to the SSRF-safe public fetcher. */
  fetchRecipePage?: FetchRecipePage;
  /** Enables server-side Instagram Reel/Post watcher analysis (cache hits remain enabled). */
  igWatchEnabled?: boolean;
  /** Optional PostHog server analytics & error tracking client. */
  analytics?: ServerAnalytics;
  /** Optional Sentry server error/APM client. */
  sentry?: ServerSentry;
  /** Optional self-hosted Expo Updates v1 service mounted at `/updates/*`. */
  ota?: OtaUpdateService;
  /** Optional Resend credentials for MCP lifecycle emails (Plan Ready). */
  resendApiKey?: string;
  emailFrom?: string;
  /** Optional remote MCP server (`/mcp` + OAuth 2.1) configuration. */
  mcp?: Partial<McpConfig>;
};

// --- App ------------------------------------------------------------------------

export function createApp(deps: AppDeps) {
  const { foods, photos, ai, db, cache, valkey, analytics, sentry, auth } = deps;
  const progressPhotos = deps.progressPhotos ?? createProgressPhotoStore({ db });
  const recipes = createRecipeService({
    ai,
    cache,
    library: deps.recipeLibrary,
    resolveFood: (q) => foods.resolveCatalogFood(q),
    log: deps.logRequests ? (line) => { console.log(line); } : undefined,
    fetchPage: deps.fetchRecipePage,
  });
  const workoutImport = createWorkoutImportService({
    ai,
    cache,
    fetchHtml: deps.fetchRecipePage,
  });
  const instagramWatch = createInstagramWatchService({
    ai,
    cache,
    resolveFood: (q) => foods.resolveCatalogFood(q),
    fetchEmbedHtml: deps.fetchRecipePage,
    enabled: deps.igWatchEnabled ?? true,
  });
  void sweepStaleIgTempFiles();

  // Shared Valkey-backed (or in-memory fallback) abuse limits.
  const aiLimit = createSharedRateLimiter({ limit: 30, windowMs: HOUR_MS, prefix: "ai", valkey });
  const planLimit = createSharedRateLimiter({ limit: 60, windowMs: HOUR_MS, prefix: "plan", valkey });
  const swapLimit = createSharedRateLimiter({ limit: 120, windowMs: HOUR_MS, prefix: "swap", valkey });
  const foodRequestLimit = createSharedRateLimiter({ limit: 30, windowMs: DAY_MS, prefix: "foodreq", valkey });
  const foodReportLimit = createSharedRateLimiter({ limit: 50, windowMs: DAY_MS, prefix: "foodrep", valkey });
  const recipeRateLimit = createSharedRateLimiter({ limit: 20, windowMs: DAY_MS, prefix: "reciperate", valkey });
  const authOtpIpLimit = createSharedRateLimiter({ limit: 30, windowMs: HOUR_MS, prefix: "auth_otp_ip", valkey });
  const authOtpEmailLimit = createSharedRateLimiter({ limit: 5, windowMs: HOUR_MS, prefix: "auth_otp_email", valkey });
  const authAttemptLimit = createSharedRateLimiter({ limit: 30, windowMs: HOUR_MS, prefix: "auth_attempt", valkey });
  const mcpLimit = createSharedRateLimiter({ limit: 120, windowMs: HOUR_MS, prefix: "mcp_user", valkey });
  const oauthLimit = createSharedRateLimiter({ limit: 120, windowMs: HOUR_MS, prefix: "mcp_oauth", valkey });
  const oauthRegisterLimit = createSharedRateLimiter({ limit: 20, windowMs: HOUR_MS, prefix: "mcp_dcr", valkey });
  const trust = deps.trustedProxy ?? "none";
  const requestIp = (c: Context) =>
    resolveClientIp({
      trust,
      socketIp: socketAddress(c),
      forwardedFor: c.req.header("x-forwarded-for"),
      cfConnectingIp: c.req.header("cf-connecting-ip"),
    });
  const requireAuth = async (c: Context) => {
    const user = await resolveOptionalUser(c, auth);
    if (deps.authRequired && !user) {
      throw new ApiError("unauthorized", "Sign in required");
    }
    return user;
  };
  const beforeAiCall = (c: Context, endpoint = c.req.path) => async () => {
    const user = await requireAuth(c);
    setAiContextUser({ userId: user?.id, endpoint });
    // Key signed-in users by user.id so CGNAT/proxy peers never collide on AI limits.
    await aiLimit(user ? `user:${user.id}` : `ip:${requestIp(c)}`);
    await checkGlobalDailyAiBudget({ valkey, limit: deps.globalDailyAiLimit });
    if (user) {
      try {
        await checkAndConsumeAiQuota({ db, valkey, user });
      } catch (err) {
        if (err instanceof ApiError && (err.code === "rate_limited" || err.code === "forbidden")) {
          const quota = await getQuotaSnapshot({ db, valkey, user }).catch(() => null);
          analytics?.capture(user.id, "quota_limit_hit", {
            endpoint,
            tier: quota?.tier === "paid" ? "paid" : "free",
            limit: quota?.limit ?? 0,
          });
        }
        throw err;
      }
    }
  };

  const AI_RESPONSE_CACHE_MS = 30 * DAY_MS;
  const CANONICAL_EXERCISE_NAMES = EXERCISE_LIBRARY.map((e) => e.name);
  const VOICE_WORKOUT_SYSTEM = voiceWorkoutSystemPrompt(CANONICAL_EXERCISE_NAMES);
  const COACH_SYSTEM = coachSystemPrompt();
  const MENU_SCAN_SYSTEM = menuScanSystemPrompt();
  const app = new Hono();
  app.use("*", async (c, next) => {
    await runWithAiContext(
      {
        endpoint: c.req.path,
        distinctId: c.req.header("x-posthog-distinct-id")?.trim() || undefined,
      },
      next,
    );
  });
  app.use(compress());
  if (analytics?.enabled) {
    app.use("*", analytics.middleware);
  }
  const allowedCorsOrigins = new Set((deps.corsOrigins ?? []).map((o) => o.trim()).filter(Boolean));
  const corsMiddleware = cors({
    origin: (origin) => {
      if (!origin) return "";
      if (
        isLocalDevOrigin(origin) ||
        origin.startsWith("ripe://") ||
        origin.startsWith("exp://") ||
        allowedCorsOrigins.has(origin)
      ) {
        return origin;
      }
      return "";
    },
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowHeaders: [
      "Accept",
      "Authorization",
      "Content-Type",
      "X-App-Attest",
      "X-Play-Integrity",
      "X-PostHog-Distinct-Id",
      "X-PostHog-Session-Id",
    ],
    exposeHeaders: ["set-auth-token"],
    credentials: true,
  });
  app.use("/v1/*", corsMiddleware);
  app.use("/api/auth/*", corsMiddleware);
  app.onError((error, c) => {
    if (
      !(error instanceof ApiError) ||
      error.code === "internal" ||
      error.code === "upstream_failed" ||
      error.code === "ai_unavailable"
    ) {
      const distinctId = c.req.header("x-posthog-distinct-id")?.trim() || "server";
      const errorCode = error instanceof ApiError ? error.code : "internal";
      if (sentry?.enabled) {
        sentry.captureException(error, {
          distinctId,
          tags: { path: c.req.path, method: c.req.method, error_code: errorCode },
        });
      } else if (analytics) {
        analytics.captureException(error, distinctId, {
          path: c.req.path,
          method: c.req.method,
          error_code: errorCode,
        });
      }
    }
    return errorHandler(error, c);
  });
  app.notFound(() => {
    throw new ApiError("not_found", "No such endpoint");
  });
  if (deps.logRequests) {
    if (deps.productionLogs) {
      app.use("*", async (c, next) => {
        const start = performance.now();
        await next();
        if (c.req.path === "/health") return;
        const ms = Math.round(performance.now() - start);
        if (c.res.status >= 400 || ms >= 250) {
          console.log(
            JSON.stringify({
              event: "http",
              method: c.req.method,
              path: c.req.path,
              status: c.res.status,
              ms,
            }),
          );
        }
      });
    } else {
      app.use(logger());
    }
  }
  app.use(
    "/v1/sync/state",
    bodyLimit({
      maxSize: 10 * 1024 * 1024,
      onError: () => {
        throw new ApiError("bad_request", "Sync payload exceeds the 10 MB limit");
      },
    }),
  );
  const limitOtpSend: MiddlewareHandler = async (c, next) => {
    await authOtpIpLimit(requestIp(c));
    const parsed = (await c.req.raw
      .clone()
      .json()
      .catch(() => null)) as { email?: unknown } | null;
    if (typeof parsed?.email === "string" && parsed.email.trim()) {
      await authOtpEmailLimit(parsed.email.trim().toLowerCase());
    }
    await next();
  };
  const limitAuthAttempt: MiddlewareHandler = async (c, next) => {
    await authAttemptLimit(requestIp(c));
    await next();
  };
  app.use("/api/auth/email-otp/send-verification-otp", limitOtpSend);
  app.use("/api/auth/sign-in/*", limitAuthAttempt);
  app.use("/api/auth/email-otp/*", limitAuthAttempt);
  app.use("/v1/auth/oauth/exchange", limitAuthAttempt);
  app.use("/v1/auth/oauth/link-ticket", limitAuthAttempt);
  app.use("/v1/auth/sessions/revoke-others", limitAuthAttempt);
  if (deps.attestationVerifier) {
    const verifyAttestation = deps.attestationVerifier;
    app.use("/v1/*", async (c, next) => {
      if (
        c.req.method === "OPTIONS" ||
        c.req.path.startsWith("/v1/webhooks/") ||
        c.req.path === "/v1/auth/oauth/start" ||
        c.req.path === "/v1/auth/oauth/complete"
      ) {
        await next();
        return;
      }
      const ok = await verifyAttestation(c.req.raw.headers, c.req.path);
      if (!ok) throw new ApiError("forbidden", "App attestation required");
      await next();
    });
    const requireAuthAttestation: MiddlewareHandler = async (c, next) => {
      if (c.req.method === "OPTIONS") {
        await next();
        return;
      }
      const ok = await verifyAttestation(c.req.raw.headers, c.req.path);
      if (!ok) throw new ApiError("forbidden", "App attestation required");
      await next();
    };
    app.use("/api/auth/email-otp/*", requireAuthAttestation);
    app.use("/api/auth/sign-in/*", requireAuthAttestation);
    app.use("/api/auth/link-social", requireAuthAttestation);
    app.use("/api/auth/update-user", requireAuthAttestation);
    app.use("/api/auth/sign-out", requireAuthAttestation);
  }

  registerAuthAndSyncRoutes(app, {
    auth,
    db,
    valkey,
    photos,
    progressPhotos,
    authRequired: deps.authRequired,
    authSecret: deps.authSecret,
    authProviders: deps.authProviders,
    allowedOAuthOrigins: [...allowedCorsOrigins],
    webhookSecrets: deps.webhookSecrets,
    billing: deps.billing,
    billingFetch: deps.billingFetch,
    analytics,
  });
  registerFamilyRoutes(app, { auth, db });
  registerLegalRoutes(app);
  registerMcpRoutes(app, {
    auth,
    authProviders: deps.authProviders,
    db,
    valkey,
    foods,
    ai,
    recipes,
    recipeLibrary: deps.recipeLibrary,
    billing: deps.billing,
    billingFetch: deps.billingFetch,
    analytics,
    resendApiKey: deps.resendApiKey,
    emailFrom: deps.emailFrom,
    config: resolveMcpConfig(deps.mcp),
    oauthLimit,
    oauthRegisterLimit,
    mcpLimit,
    requestIp,
    beforeAiCallForUser: async (user, endpoint) => {
      setAiContextUser({ userId: user.id, endpoint });
      await aiLimit(`user:${user.id}`);
      await checkGlobalDailyAiBudget({ valkey, limit: deps.globalDailyAiLimit });
      await checkAndConsumeAiQuota({ db, valkey, user });
    },
  });
  if (deps.ota) {
    registerUpdatesRoutes(app, { ota: deps.ota, valkey, requestIp });
  }

  // Checks the database too (cached briefly so frequent polls don't wait on a
  // round-trip every time), so an uptime monitor sees a broken one.
  // `minAppVersion` tells old builds to update (lib/updates/minVersion.ts).
  let healthOkUntil = 0;
  let healthInFlight: Promise<boolean> | null = null;
  const checkDbHealth = async (): Promise<boolean> => {
    const now = Date.now();
    if (now < healthOkUntil) return true;
    if (healthInFlight) return healthInFlight;
    healthInFlight = (async () => {
      try {
        await db.execute(sql`SELECT 1`);
        healthOkUntil = Date.now() + 5_000;
        return true;
      } catch {
        healthOkUntil = 0;
        return false;
      } finally {
        healthInFlight = null;
      }
    })();
    return healthInFlight;
  };
  app.get("/health", async (c) => {
    if (!(await checkDbHealth())) {
      return c.json({ status: "db_unavailable" }, 503);
    }
    return c.json({
      status: "ok",
      minAppVersion: deps.minAppVersion || null,
      ...(getEveryonePro() ? { everyonePro: true } : {}),
    });
  });

  const routeContext: AppRouteContext = {
    db,
    ai,
    foods,
    photos,
    progressPhotos,
    auth,
    cache,
    analytics,
    valkey,
    authRequired: deps.authRequired,
    recipes,
    workoutImport,
    instagramWatch,
    requestIp,
    requireAuth,
    beforeAiCall,
    planLimit,
    swapLimit,
    foodRequestLimit,
    foodReportLimit,
    recipeRateLimit,
    aiResponseCacheMs: AI_RESPONSE_CACHE_MS,
    voiceWorkoutSystem: VOICE_WORKOUT_SYSTEM,
    coachSystem: COACH_SYSTEM,
    menuScanSystem: MENU_SCAN_SYSTEM,
    isSupportedImage,
  };
  registerMealRoutes(app, routeContext);
  registerPlanRoutes(app, routeContext);
  registerCoachingRoutes(app, routeContext);
  registerShareRoutes(app, routeContext);
  registerSkinRoutes(app, routeContext);

  return app;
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


