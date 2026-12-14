/**
 * Meal analysis configuration.
 *
 * Recognition uses server-side Gemini multimodal when online. Nutrients are
 * fetched from the server and cached locally in MMKV for offline use.
 */

export const mealConfig = {
  maxUserInputLength: 500,
} as const;
