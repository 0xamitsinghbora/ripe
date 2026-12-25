import path from "node:path";
import { z } from "zod";
import { MEDIA_RESOLUTIONS, THINKING_LEVELS } from "./ai/model";
import { parseTrustedProxy } from "./clientIp";

/** An optional setting where an empty value (`AI_MODEL=`) means unset. */
const optional = <T extends z.ZodType<string>>(schema: T) =>
  z.union([z.literal(""), schema]).optional().transform((value) => (value === "" ? undefined : value));

const optionalBool = (defaultVal?: boolean) =>
  z
    .union([z.literal(""), z.enum(["true", "false", "1", "0"])])
    .optional()
    .transform((v) => {
      if (v === undefined || v === "") return defaultVal;
      return v === "true" || v === "1";
    });

const TEST_FALLBACK_AUTH_SECRET = "ripe-test-auth-secret-not-for-dev-or-prod-32bytes";

const EnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(8000),
  DATABASE_URL: optional(
    z
      .string()
      .refine((u) => /^postgres(ql)?:\/\//i.test(u), "DATABASE_URL must be a postgres:// or postgresql:// URL"),
  ),
  /** Max connections per API worker (tune down when using PgBouncer transaction pooling). */
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  /** Disable prepared statements (`false`) when running behind PgBouncer transaction poolers. */
  DATABASE_PREPARE: optionalBool(true),
  RUN_MIGRATIONS_ON_BOOT: optionalBool(),
  VALKEY_URL: optional(
    z
      .string()
      .refine((u) => /^(redis|rediss|valkey|valkeys):\/\//i.test(u), "VALKEY_URL must be a redis:// or valkey:// URL"),
  ),
  /** Better Auth signing secret (>=32 chars in production). */
  BETTER_AUTH_SECRET: optional(z.string().min(16, "BETTER_AUTH_SECRET must be at least 16 characters")),
  BETTER_AUTH_URL: optional(z.url("BETTER_AUTH_URL must be a valid URL")),
  /** Require authenticated user session on /v1/* routes (defaults to true in production). */
  AUTH_REQUIRED: optionalBool(),
  /** Optional comma-separated web origins allowed by CORS (in addition to localhost/ripe://). */
  CORS_ORIGINS: optional(z.string()),
  /** Enables server-side Instagram Reel/Post watcher analysis routes (cache hits stay on). */
  IG_WATCH_ENABLED: optionalBool(true),
  /** Optional external extractor endpoint (future self-hosted adapter; unset by default). */
  IG_EXTRACTOR_URL: optional(z.url("IG_EXTRACTOR_URL must be a valid URL")),
  /** Optional bearer token sent to IG_EXTRACTOR_URL. */
  IG_EXTRACTOR_TOKEN: optional(z.string().min(16, "IG_EXTRACTOR_TOKEN must be at least 16 characters")),
  /** Optional app-attestation HMAC/verifier secret guarding API & OTP routes against bots. */
  APP_ATTEST_SECRET: optional(z.string().min(16, "APP_ATTEST_SECRET must be at least 16 characters")),
  /** Optional PostHog project API key and ingest host for server-side analytics & error tracking. */
  POSTHOG_API_KEY: optional(z.string()),
  POSTHOG_HOST: optional(z.url("POSTHOG_HOST must be a valid URL")),
  /** Optional Sentry DSN, environment, and trace sample rate for server crash/APM tracking. */
  SENTRY_DSN: optional(z.url("SENTRY_DSN must be a valid URL")),
  SENTRY_ENVIRONMENT: optional(z.string()),
  SENTRY_TRACES_SAMPLE_RATE: z
    .union([z.literal(""), z.coerce.number().min(0).max(1)])
    .optional()
    .transform((v) => (typeof v === "number" ? v : undefined)),
  APPLE_CLIENT_ID: optional(z.string()),
  APPLE_CLIENT_SECRET: optional(z.string()),
  APPLE_APP_BUNDLE_ID: optional(z.string()),
  GOOGLE_CLIENT_ID: optional(z.string()),
  GOOGLE_CLIENT_SECRET: optional(z.string()),
  RESEND_API_KEY: optional(z.string()),
  EMAIL_FROM: optional(z.string()),
  /** Empty means the default Gemini model (see ai/model.ts). */
  AI_MODEL: optional(z.string()),
  /** Default thinking level for text calls (minimal, low, medium, high). */
  AI_THINKING: optional(z.enum(THINKING_LEVELS)),
  /** Global daily Gemini call budget across all users (circuit breaker against cost spikes). */
  AI_DAILY_GLOBAL_LIMIT: z.union([z.literal(""), z.coerce.number().int().positive()]).optional().transform((v) => (typeof v === "number" ? v : undefined)),
  /** Model for meal photos. Empty means AI_MODEL. */
  AI_PHOTO_MODEL: optional(z.string()),
  /** How hard the photo model thinks (minimal, low, medium, high). Empty: the model's default. */
  AI_PHOTO_THINKING: optional(z.enum(THINKING_LEVELS)),
  /** Image detail the photo model sees (low, medium, high). Empty: model's default. */
  AI_PHOTO_MEDIA_RESOLUTION: optional(z.enum(MEDIA_RESOLUTIONS)),
  /** Blend photo portions with a size measured against the plate or katori. Off until the weighed-plate eval shows it helps. */
  PHOTO_SCALE_PORTIONS: z
    .enum(["true", "false", "1", "0"])
    .default("false")
    .transform((v) => v === "true" || v === "1"),
  GEMINI_API_KEY: z.string().optional(),
  DATA_DIR: z.string().default("./data"),
  /**
   * Where meal photo bytes go: "disk" (DATA_DIR/photos), "db" (Postgres),
   * or "s3" (Cloudflare R2 / RustFS / MinIO).
   */
  PHOTO_STORAGE: z.enum(["disk", "db", "s3"]).default("disk"),
  S3_ENDPOINT: optional(z.url("S3_ENDPOINT must be a valid URL")),
  /** Public base URL used in presigned PUT URLs sent to mobile clients (defaults to S3_ENDPOINT). */
  S3_PUBLIC_ENDPOINT: optional(z.url("S3_PUBLIC_ENDPOINT must be a valid URL")),
  S3_REGION: optional(z.string()),
  S3_BUCKET: optional(z.string()),
  S3_ACCESS_KEY_ID: optional(z.string()),
  S3_SECRET_ACCESS_KEY: optional(z.string()),
  S3_FORCE_PATH_STYLE: optionalBool(false),
  /** Dedicated S3/R2 bucket for self-hosted OTA bundles & assets (no expiry rule!). */
  S3_OTA_BUCKET: optional(z.string()),
  /** Dedicated S3/R2 bucket for persistent skin & body progress photos (no 7-day expiry!). */
  S3_PROGRESS_BUCKET: optional(z.string()),
  /** Enables self-hosted expo-updates Protocol v1 routes at `/updates/*`. */
  OTA_ENABLED: optionalBool(false),
  /** Bearer token required by `/updates/admin/*` publish endpoints (fail closed if unset). */
  OTA_PUBLISH_TOKEN: optional(z.string().min(16, "OTA_PUBLISH_TOKEN must be at least 16 characters")),
  /** RSA private key PEM (raw or base64) used to sign Expo update manifests. */
  OTA_SIGNING_PRIVATE_KEY: optional(z.string()),
  /** Optional path to the RSA private key PEM file for local development. */
  OTA_SIGNING_PRIVATE_KEY_PATH: optional(z.string()),
  /** Code-signing key identifier matching `updates.codeSigningMetadata.keyid`. */
  OTA_SIGNING_KEY_ID: optional(z.string().min(1).max(64)),
  /** Optional public HTTPS CDN base URL (e.g. Cloudflare R2) for serving OTA assets directly. */
  OTA_ASSET_PUBLIC_URL: optional(z.url("OTA_ASSET_PUBLIC_URL must be a valid URL")),
  /**
   * Gives every signed-in user Ripe Pro. On until a payment gateway is live:
   * set it to false then, and plans and free limits apply again.
   */
  EVERYONE_PRO: optionalBool(true),
  /** Billing webhook verification & checkout secrets. */
  REVENUECAT_WEBHOOK_AUTH: optional(z.string()),
  REVENUECAT_SECRET_API_KEY: optional(z.string()),
  STRIPE_SECRET_KEY: optional(z.string()),
  STRIPE_WEBHOOK_SECRET: optional(z.string()),
  STRIPE_PRICE_MAP_JSON: optional(z.string()),
  RAZORPAY_KEY_ID: optional(z.string()),
  RAZORPAY_KEY_SECRET: optional(z.string()),
  RAZORPAY_WEBHOOK_SECRET: optional(z.string()),
  BILLING_RETURN_URL: optional(z.string()),
  /** Remote MCP server (`/mcp`) feature flag and monetization mode. */
  MCP_ENABLED: optionalBool(false),
  MCP_ACCESS_MODE: z.enum(["trial_21d", "freemium_funnel", "pro_only"]).default("trial_21d"),
  MCP_PUBLIC_BASE_URL: optional(z.url("MCP_PUBLIC_BASE_URL must be a valid URL")),
  MCP_FREE_WEEKLY_LOGS: z.coerce.number().int().min(0).max(50).default(3),
  MCP_FREE_TRIAL_DAYS: z.coerce.number().int().min(0).max(90).default(7),
  /** Comma-separated exact OAuth redirect URIs allowed for built-in/seeded MCP clients. */
  MCP_ALLOWED_OAUTH_REDIRECTS: optional(z.string()),
  /** Comma-separated HTTPS hostnames allowed for RFC 7591 Dynamic Client Registration. */
  MCP_DCR_ALLOWED_HOSTS: optional(z.string()),
  /** Comma-separated HTTPS origins allowed for MCP checkout redirect-back links. */
  MCP_ALLOWED_RETURN_ORIGINS: optional(z.string()),
  /** Optional mobile store URLs included in MCP app-download CTAs. */
  RIPE_IOS_STORE_URL: optional(z.url("RIPE_IOS_STORE_URL must be a valid URL")),
  RIPE_ANDROID_STORE_URL: optional(z.url("RIPE_ANDROID_STORE_URL must be a valid URL")),
  /**
   * The oldest app version (semver, "1.2.0") still allowed to run; older
   * builds show a "please update" screen. Empty: no minimum.
   */
  MIN_APP_VERSION: z
    .string()
    .regex(/^(\d+\.\d+\.\d+)?$/, "MIN_APP_VERSION must look like 1.2.0")
    .default(""),
  /**
   * Who tells us the client's IP (for rate limits): "none" (the socket),
   * "cloudflare" (CF-Connecting-IP) or the number of proxies that append to
   * X-Forwarded-For. A wrong value lets clients pick their own IP.
   */
  TRUSTED_PROXY: z
    .string()
    .default("none")
    .transform((value, ctx) => {
      const parsed = parseTrustedProxy(value);
      if (parsed === null) {
        ctx.addIssue({ code: "custom", message: 'TRUSTED_PROXY must be "none", "cloudflare" or a hop count (1-10)' });
        return z.NEVER;
      }
      return parsed;
    }),
});

export type ServerEnv = Omit<
  z.infer<typeof EnvSchema>,
  "RUN_MIGRATIONS_ON_BOOT" | "AUTH_REQUIRED" | "BETTER_AUTH_SECRET" | "BETTER_AUTH_URL" | "CORS_ORIGINS" | "OTA_ENABLED" | "MCP_ENABLED" | "MCP_ALLOWED_OAUTH_REDIRECTS" | "MCP_DCR_ALLOWED_HOSTS" | "MCP_ALLOWED_RETURN_ORIGINS"
> & {
  RUN_MIGRATIONS_ON_BOOT: boolean;
  AUTH_REQUIRED: boolean;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  CORS_ORIGINS: string[];
  OTA_ENABLED: boolean;
  MCP_ENABLED: boolean;
  MCP_ALLOWED_OAUTH_REDIRECTS: string[];
  MCP_DCR_ALLOWED_HOSTS: string[];
  MCP_ALLOWED_RETURN_ORIGINS: string[];
  /** Absolute paths derived from DATA_DIR. */
  paths: { data: string; food: string; recipes: string; photos: string; progressPhotos: string; ota: string };
};

/**
 * Returns non-fatal configuration warnings when production auth settings are
 * incomplete (e.g. localhost `BETTER_AUTH_URL`, missing `RESEND_API_KEY` or `VALKEY_URL`).
 */
export function getProductionAuthWarnings(env: ServerEnv): string[] {
  if (env.NODE_ENV !== "production" || !env.AUTH_REQUIRED) return [];
  const warnings: string[] = [];
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(env.BETTER_AUTH_URL)) {
    warnings.push(
      "BETTER_AUTH_URL is unset or points to localhost in production; OAuth redirects and secure cookies require your public HTTPS API URL.",
    );
  }
  if (!env.RESEND_API_KEY) {
    warnings.push(
      "RESEND_API_KEY is unset in production; Email OTP sign-in requests will fail closed until RESEND_API_KEY is configured.",
    );
  }
  if (!env.VALKEY_URL) {
    warnings.push(
      "VALKEY_URL is unset in production; OAuth handoff codes and auth rate limits are stored in-memory per worker.",
    );
  }
  if (env.TRUSTED_PROXY === "none") {
    warnings.push(
      'TRUSTED_PROXY is "none" in production; behind a load balancer or reverse proxy all users will share one rate-limit bucket. Set TRUSTED_PROXY to "cloudflare" or the proxy hop count (1-10).',
    );
  }
  if (env.EVERYONE_PRO !== false) {
    warnings.push(
      "EVERYONE_PRO is true in production; every signed-in account receives paid AI quotas. Set EVERYONE_PRO=false once billing is live.",
    );
  }
  if (!env.AI_DAILY_GLOBAL_LIMIT) {
    warnings.push(
      "AI_DAILY_GLOBAL_LIMIT is unset in production; global Gemini API spend has no daily circuit breaker.",
    );
  }
  return warnings;
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): ServerEnv {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map(
      (i) => `${i.path.join(".")}: ${i.message}`,
    );
    throw new Error(`Invalid server environment:\n  ${issues.join("\n  ")}`);
  }
  const env = parsed.data;
  const authRequired = env.AUTH_REQUIRED ?? env.NODE_ENV === "production";
  if (env.NODE_ENV !== "test" && !env.DATABASE_URL) {
    throw new Error(
      "DATABASE_URL is required (start Postgres with `docker compose up -d` and set DATABASE_URL in server/.env)",
    );
  }
  if (env.NODE_ENV !== "test" && (env.NODE_ENV !== "production" || authRequired) && !env.BETTER_AUTH_SECRET) {
    throw new Error("BETTER_AUTH_SECRET is required in development and production");
  }
  if (env.PHOTO_STORAGE === "s3" && (!env.S3_BUCKET || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY)) {
    throw new Error("PHOTO_STORAGE=s3 requires S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY");
  }
  const otaEnabled = env.OTA_ENABLED ?? false;
  if (otaEnabled) {
    if (!env.OTA_SIGNING_PRIVATE_KEY && !env.OTA_SIGNING_PRIVATE_KEY_PATH) {
      throw new Error(
        "OTA_ENABLED=true requires OTA_SIGNING_PRIVATE_KEY or OTA_SIGNING_PRIVATE_KEY_PATH (run `npm run ota:keygen` for local dev)",
      );
    }
    if (env.PHOTO_STORAGE === "s3" && !env.S3_OTA_BUCKET) {
      throw new Error(
        "OTA_ENABLED=true with PHOTO_STORAGE=s3 requires S3_OTA_BUCKET (separate from S3_BUCKET so 7-day meal photo expiry cannot delete OTA bundles)",
      );
    }
  }
  if (env.PHOTO_STORAGE === "s3" && !env.S3_PROGRESS_BUCKET) {
    throw new Error(
      "PHOTO_STORAGE=s3 requires S3_PROGRESS_BUCKET (separate from S3_BUCKET so 7-day meal photo expiry cannot delete progress photos)",
    );
  }
  const data = path.resolve(env.DATA_DIR);
  const corsOrigins = (env.CORS_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  const mcpAllowedOauthRedirects = (env.MCP_ALLOWED_OAUTH_REDIRECTS ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  const mcpDcrAllowedHosts = (env.MCP_DCR_ALLOWED_HOSTS ?? "oauth-redirect.googleusercontent.com,chatgpt.com,claude.ai")
    .split(",")
    .map((o) => o.trim().toLowerCase())
    .filter(Boolean);
  const mcpAllowedReturnOrigins = (env.MCP_ALLOWED_RETURN_ORIGINS ?? "https://ripe.app,https://chatgpt.com,https://gemini.google.com")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  return {
    ...env,
    AUTH_REQUIRED: authRequired,
    RUN_MIGRATIONS_ON_BOOT: env.RUN_MIGRATIONS_ON_BOOT ?? env.NODE_ENV !== "production",
    BETTER_AUTH_SECRET: env.BETTER_AUTH_SECRET ?? TEST_FALLBACK_AUTH_SECRET,
    BETTER_AUTH_URL: env.BETTER_AUTH_URL ?? `http://localhost:${env.PORT}`,
    CORS_ORIGINS: corsOrigins,
    OTA_ENABLED: otaEnabled,
    MCP_ENABLED: env.MCP_ENABLED ?? false,
    MCP_ALLOWED_OAUTH_REDIRECTS: mcpAllowedOauthRedirects,
    MCP_DCR_ALLOWED_HOSTS: mcpDcrAllowedHosts,
    MCP_ALLOWED_RETURN_ORIGINS: mcpAllowedReturnOrigins,
    paths: {
      data,
      food: path.join(data, "food"),
      recipes: path.join(data, "recipes"),
      photos: path.join(data, "photos"),
      progressPhotos: path.join(data, "progress-photos"),
      ota: path.join(data, "ota"),
    },
  };
}
