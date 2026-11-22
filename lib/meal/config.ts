/**
 * Meal analysis configuration.
 *
 * Recognition uses server-side Gemma multimodal when online, with on-device
 * CLIP as fallback. Nutrients are fetched from the server and cached locally
 * in MMKV for offline use.
 */

export const mealConfig = {
  candidatesPerItem: 8,
  maxUserInputLength: 500,
} as const;
