/** An image sent to the model. Both providers accept JPEG, PNG, GIF and WebP. */
export type ModelImage = { data: Uint8Array; mediaType: SupportedImageType };

export const SUPPORTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;
export type SupportedImageType = (typeof SUPPORTED_IMAGE_TYPES)[number];

/**
 * The model the server talks to. Implemented by ./gemini.ts (default, has a
 * free tier) and ./claude.ts; tests use a fake.
 */
export type Ai = {
  /** Sends one prompt (optionally with images) and returns the parsed JSON reply. */
  json: (prompt: string, options?: { images?: ModelImage[]; timeoutMs?: number }) => Promise<unknown>;
};

export const DEFAULT_TIMEOUT_MS = 60_000;
