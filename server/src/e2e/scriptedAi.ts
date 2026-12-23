import type { Ai } from "../ai/model";
import {
  BATCH_PREP_SCHEMA,
  COACH_ANSWER_SCHEMA,
  CRAVING_OR_IMPORT_RECIPE_SCHEMA,
  CRAVING_RECIPE_SCHEMA,
  MENU_SCAN_SCHEMA,
  PHOTO_SCHEMA,
  PRODUCT_SWAPS_SCHEMA,
  RECIPE_SCHEMA,
  SKIN_OCR_SCHEMA,
  SKIN_PHOTO_SCHEMA,
} from "../ai/schemas";
import { ApiError } from "../http";
import { E2E_BATCH_PREP, E2E_COACH_ANSWER, E2E_CRAVING, E2E_MENU_SCAN, E2E_PHOTO, E2E_PRODUCT_SWAPS, E2E_RECIPE } from "./fixtures";

/**
 * A model stand-in for e2e runs: fixed replies for the prompts app flows
 * check, chosen by the JSON schema the caller asks for. Everything else fails
 * like an unreachable model, which exercises the app's fallbacks.
 */
export function createScriptedAi(): Ai {
  const replies = new Map<unknown, unknown>([
    [COACH_ANSWER_SCHEMA, { answer: E2E_COACH_ANSWER }],
    [PHOTO_SCHEMA, E2E_PHOTO],
    [MENU_SCAN_SCHEMA, E2E_MENU_SCAN],
    [PRODUCT_SWAPS_SCHEMA, E2E_PRODUCT_SWAPS],
    [RECIPE_SCHEMA, E2E_RECIPE],
    [CRAVING_RECIPE_SCHEMA, E2E_CRAVING],
    [CRAVING_OR_IMPORT_RECIPE_SCHEMA, E2E_CRAVING],
    [BATCH_PREP_SCHEMA, E2E_BATCH_PREP],
    [
      SKIN_PHOTO_SCHEMA,
      {
        photoQuality: "ok",
        observations: {
          oiliness: "mild",
          dryness: "none",
          visibleBreakouts: "mild",
          redness: "none",
          unevenTone: "none",
        },
        suggestedConcerns: ["acne"],
        summary: "Mild shine and a few visible blemishes in even daylight.",
        redFlags: [],
      },
    ],
    [
      SKIN_OCR_SCHEMA,
      { ingredients: ["Aqua", "Glycerin", "Niacinamide", "Panthenol", "Ceramide NP"] },
    ],
  ]);
  return {
    json(_prompt, options) {
      if (options?.schema && replies.has(options.schema)) {
        return Promise.resolve(structuredClone(replies.get(options.schema)));
      }
      return Promise.reject(new ApiError("ai_unavailable", "the e2e server has no scripted reply for this prompt"));
    },
  };
}
