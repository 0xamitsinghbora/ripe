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

type JsonOptions = {
  images?: ModelImage[];
  /** Public YouTube URLs passed as `fileData.fileUri` so Gemini watches the video directly. */
  videoUrls?: string[];
  /** Local ephemeral video file uploaded through Gemini Files API and deleted in `finally`. */
  videoFile?: { path: string; mimeType: "video/mp4" };
  /** Static instructions & reference lists, placed before `contents` for implicit prefix caching. */
  systemInstruction?: string;
  timeoutMs?: number;
  schema?: JsonSchema;
  temperature?: number;
  /** Caps output + thinking tokens to prevent runaway JSON loops. */
  maxOutputTokens?: number;
  /** How hard the model thinks first; unset leaves the model's default. */
  thinking?: ThinkingLevel;
  /** How much detail of each image the model sees; unset leaves the model's default. */
  mediaResolution?: MediaResolution;
};

export const DEFAULT_TIMEOUT_MS = 60_000;

/** The model Gemini uses for text endpoints when AI_MODEL is unset. */
export const DEFAULT_MODEL = "gemini-3.5-flash-lite";

/** Default thinking budget for JSON text endpoints (prevents output-billed reasoning tokens). */
export const DEFAULT_TEXT_THINKING: ThinkingLevel = "minimal";

/** The model Gemini uses for meal photos when AI_PHOTO_MODEL and AI_MODEL are unset. */
export const DEFAULT_PHOTO_MODEL = "gemini-3.5-flash-lite";

/** Balanced default detail for meal photos (~560 tokens/image) when AI_PHOTO_MEDIA_RESOLUTION is unset. */
export const DEFAULT_PHOTO_MEDIA_RESOLUTION: MediaResolution = "medium";

/**
 * The model for meal photos when AI_PHOTO_MODEL is unset: AI_MODEL, else the
 * photo default. Judging portions from a photo is where a cheap model is
 * weakest, so photos can use a stronger one than text; pick it with the
 * weighed-plate eval.
 */
export function photoModel(env: { AI_MODEL?: string; AI_PHOTO_MODEL?: string }): string {
  return env.AI_PHOTO_MODEL ?? env.AI_MODEL ?? DEFAULT_PHOTO_MODEL;
}
