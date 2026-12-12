import path from "node:path";
import { z } from "zod";
import { MEDIA_RESOLUTIONS, THINKING_LEVELS } from "./ai/model";

const EnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(8000),
  DATABASE_URL: z.string().optional(),
  JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 characters"),
  /** Empty means the default Gemini model (see ai/model.ts). */
  AI_MODEL: z
    .string()
    .optional()
    .transform((value) => (value === "" ? undefined : value)),
  /** Model for meal photos (ISS-053). Empty means AI_MODEL. */
  AI_PHOTO_MODEL: z
    .string()
    .optional()
    .transform((value) => (value === "" ? undefined : value)),
  /** How hard the photo model thinks (minimal, low, medium, high). Empty: the model's default. */
  AI_PHOTO_THINKING: z
    .enum(["", ...THINKING_LEVELS])
    .optional()
    .transform((value) => (value === "" ? undefined : value)),
  /** Image detail the photo model sees (low, medium, high). Empty: the model's default. */
  AI_PHOTO_MEDIA_RESOLUTION: z
    .enum(["", ...MEDIA_RESOLUTIONS])
    .optional()
    .transform((value) => (value === "" ? undefined : value)),
  /**
   * Blend photo portions with a size measured against the plate or katori
   * (ISS-054). Off until the weighed-plate eval (ISS-052) shows it helps.
   */
  PHOTO_SCALE_PORTIONS: z
    .enum(["true", "false", "1", "0"])
    .default("false")
    .transform((v) => v === "true" || v === "1"),
  GEMINI_API_KEY: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default("Ripe <login@example.com>"),
  /**
   * Apple sign-in audiences, comma-separated: the iOS bundle id (plus a
   * Services ID if web sign-in is ever added). Empty: Apple sign-in off.
   */
  APPLE_CLIENT_IDS: z.string().default("com.ripe.app"),
  /**
   * Google sign-in audiences, comma-separated: the web OAuth client id the app
   * passes as `webClientId`, and the iOS client id. Empty: Google sign-in off.
   */
  GOOGLE_CLIENT_IDS: z.string().default(""),
  DATA_DIR: z.string().default("./data"),
  /**
   * Where meal photo bytes go: "disk" (DATA_DIR/photos) or "db" (Postgres),
   * for hosts whose disk is wiped on restart.
   */
  PHOTO_STORAGE: z.enum(["disk", "db"]).default("disk"),
  /** RevenueCat secret API key (sk_...). Unset: nobody is Pro. */
  REVENUECAT_SECRET_KEY: z.string().optional(),
  /** The Authorization header value set on the RevenueCat webhook. */
  REVENUECAT_WEBHOOK_AUTH: z.string().optional(),
  REVENUECAT_ENTITLEMENT: z.string().default("pro"),
  /**
   * "true" makes everything free for everyone: no daily allowance on photos
   * or plans, and the app shows no paywall (the hourly abuse limits stay).
   * Defaulted to true during dev/India testing (ISS-103); set "false" to
   * enforce Ripe Pro gating.
   */
  FREE_FOR_ALL: z
    .enum(["true", "false", "1", "0"])
    .default("true")
    .transform((v) => v === "true" || v === "1"),
  /** What a free account gets per UTC day before the paywall. */
  FREE_PHOTOS_PER_DAY: z.coerce.number().int().nonnegative().default(3),
  /**
   * Model calls (photos, second looks excluded; corrections the rules can't
   * read; new recipes) one account may make per UTC day, whatever its plan
   * and even with FREE_FOR_ALL: a ceiling on any one user's AI cost. 0: no cap.
   */
  AI_DAILY_CAP: z.coerce.number().int().nonnegative().default(60),
  /**
   * The oldest app version (semver, "1.2.0") still allowed to run; older
   * builds show a "please update" screen. Empty: no minimum.
   */
  MIN_APP_VERSION: z
    .string()
    .regex(/^(\d+\.\d+\.\d+)?$/, "MIN_APP_VERSION must look like 1.2.0")
    .default(""),
  /** Optional Redis connection URL for hot lookup caching & distributed rate limiting (ISS-086). */
  REDIS_URL: z.string().optional(),
  /** Sentry DSN for the server's own errors. Empty: off. */
  SENTRY_DSN: z.string().default(""),
  /** Where users write about privacy and data requests; shown in the privacy policy and terms. */
  LEGAL_CONTACT_EMAIL: z.string().default(""),
});

export type Env = z.infer<typeof EnvSchema> & {
  /** Absolute paths derived from DATA_DIR. */
  paths: { data: string; food: string; recipes: string; photos: string; pglite: string };
};

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map(
      (i) => `${i.path.join(".")}: ${i.message}`,
    );
    throw new Error(`Invalid server environment:\n  ${issues.join("\n  ")}`);
  }
  const env = parsed.data;
  if (env.NODE_ENV === "production" && !env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required in production");
  }
  const data = path.resolve(env.DATA_DIR);
  return {
    ...env,
    paths: {
      data,
      food: path.join(data, "food"),
      recipes: path.join(data, "recipes"),
      photos: path.join(data, "photos"),
      pglite: path.join(data, "pglite"),
    },
  };
}
