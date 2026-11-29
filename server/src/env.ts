import path from "node:path";
import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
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
  AI_EFFORT: z.enum(["low", "medium", "high", "xhigh", "max"]).default("medium"),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default("Ripe <login@example.com>"),
  DATA_DIR: z.string().default("./data"),
});

export type Env = z.infer<typeof EnvSchema> & {
  /** Absolute paths derived from DATA_DIR. */
  paths: { data: string; food: string; photos: string; pglite: string };
};

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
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
