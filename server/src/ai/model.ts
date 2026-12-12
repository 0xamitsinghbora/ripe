import type { JsonSchema } from "./schemas";

/** An image sent to the model (JPEG, PNG, GIF or WebP). */
export type ModelImage = { data: Uint8Array; mediaType: SupportedImageType };

export const SUPPORTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;
export type SupportedImageType = (typeof SUPPORTED_IMAGE_TYPES)[number];

/**
 * The model the server talks to. Implemented by ./gemini.ts; tests use a fake.
 */
export type Ai = {
  /**
   * Sends one prompt (optionally with images) and returns the parsed JSON
   * reply. With `schema`, the provider is asked to enforce that shape.
   */
  json: (prompt: string, options?: JsonOptions) => Promise<unknown>;
};

export const THINKING_LEVELS = ["minimal", "low", "medium", "high"] as const;
export type ThinkingLevel = (typeof THINKING_LEVELS)[number];
export const MEDIA_RESOLUTIONS = ["low", "medium", "high"] as const;
export type MediaResolution = (typeof MEDIA_RESOLUTIONS)[number];

export type JsonOptions = {
  images?: ModelImage[];
  timeoutMs?: number;
  schema?: JsonSchema;
  temperature?: number;
  /** How hard the model thinks first; unset leaves the model's default. */
  thinking?: ThinkingLevel;
  /** How much detail of each image the model sees; unset leaves the model's default. */
  mediaResolution?: MediaResolution;
};

export const DEFAULT_TIMEOUT_MS = 60_000;

/** The model Gemini uses when AI_MODEL is unset. */
export const DEFAULT_MODEL = "gemini-3.5-flash-lite";

/**
 * The model for meal photos when AI_PHOTO_MODEL is unset: AI_MODEL, else the
 * default. Judging portions from a photo is where a cheap model is weakest,
 * so photos can use a stronger one than text (ISS-053); pick it with the
 * weighed-plate eval (ISS-052).
 */
export function photoModel(env: { AI_MODEL?: string; AI_PHOTO_MODEL?: string }): string {
  return env.AI_PHOTO_MODEL ?? env.AI_MODEL ?? DEFAULT_MODEL;
}
