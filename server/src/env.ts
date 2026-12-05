import path from "node:path";
import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(8000),
  DATABASE_URL: z.string().optional(),
  JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 characters"),
  /** Which model provider answers photo, text-estimate and plan requests. */
  AI_PROVIDER: z.enum(["gemini", "claude"]).default("gemini"),
  /** Empty means the provider's default (see index.ts). */
  AI_MODEL: z
    .string()
    .optional()
    .transform((value) => (value === "" ? undefined : value)),
  GEMINI_API_KEY: z.string().optional(),
  /** Optional for Claude: the SDK also finds an `ant auth login` profile. */
  ANTHROPIC_API_KEY: z.string().optional(),
  /** Claude only: how hard the model thinks. */
  AI_EFFORT: z
    .enum(["low", "medium", "high", "xhigh", "max"])
    .default("medium"),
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
   * For testing, until we decide what Pro includes.
   */
  FREE_FOR_ALL: z
    .enum(["true", "false", "1", "0"])
    .default("false")
    .transform((v) => v === "true" || v === "1"),
  /** What a free account gets per UTC day before the paywall. */
  FREE_PHOTOS_PER_DAY: z.coerce.number().int().nonnegative().default(3),
  FREE_PLANS_PER_DAY: z.coerce.number().int().nonnegative().default(2),
  /**
   * Who makes meal and workout plans: "rules" (the deterministic rules
   * engines, no model call) or "model" (the model, with the rules engines as
   * fallback; kept for rollback).
   */
  PLAN_ENGINE: z.enum(["rules", "model"]).default("rules"),
});

export type Env = z.infer<typeof EnvSchema> & {
  /** Absolute paths derived from DATA_DIR. */
  paths: { data: string; food: string; photos: string; pglite: string };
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
      photos: path.join(data, "photos"),
      pglite: path.join(data, "pglite"),
    },
  };
}
