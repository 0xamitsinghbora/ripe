import path from "node:path";
import { z } from "zod";
import { MEDIA_RESOLUTIONS, THINKING_LEVELS } from "./ai/model";
import { parseTrustedProxy } from "./clientIp";

/** An optional setting where an empty value (`AI_MODEL=`) means unset. */
const optional = <T extends z.ZodType<string>>(schema: T) =>
  z.union([z.literal(""), schema]).optional().transform((value) => (value === "" ? undefined : value));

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
  /** Empty means the default Gemini model (see ai/model.ts). */
  AI_MODEL: optional(z.string()),
  /** Model for meal photos. Empty means AI_MODEL. */
  AI_PHOTO_MODEL: optional(z.string()),
  /** How hard the photo model thinks (minimal, low, medium, high). Empty: the model's default. */
  AI_PHOTO_THINKING: optional(z.enum(THINKING_LEVELS)),
  /** Image detail the photo model sees (low, medium, high). Empty: the model's default. */
  AI_PHOTO_MEDIA_RESOLUTION: optional(z.enum(MEDIA_RESOLUTIONS)),
  /** Blend photo portions with a size measured against the plate or katori. Off until the weighed-plate eval shows it helps. */
  PHOTO_SCALE_PORTIONS: z
    .enum(["true", "false", "1", "0"])
    .default("false")
    .transform((v) => v === "true" || v === "1"),
  GEMINI_API_KEY: z.string().optional(),
  DATA_DIR: z.string().default("./data"),
  /**
   * Where meal photo bytes go: "disk" (DATA_DIR/photos) or "db" (Postgres),
   * for hosts whose disk is wiped on restart.
   */
  PHOTO_STORAGE: z.enum(["disk", "db"]).default("disk"),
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

type Env = z.infer<typeof EnvSchema> & {
  /** Absolute paths derived from DATA_DIR. */
  paths: { data: string; food: string; recipes: string; photos: string };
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
  if (env.NODE_ENV !== "test" && !env.DATABASE_URL) {
    throw new Error(
      "DATABASE_URL is required (start Postgres with `docker compose up -d` and set DATABASE_URL in server/.env)",
    );
  }
  const data = path.resolve(env.DATA_DIR);
  return {
    ...env,
    paths: {
      data,
      food: path.join(data, "food"),
      recipes: path.join(data, "recipes"),
      photos: path.join(data, "photos"),
    },
  };
}
