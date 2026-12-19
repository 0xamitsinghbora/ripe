import type { Ai } from "../ai/model";
import { COACH_ANSWER_SCHEMA, PHOTO_SCHEMA, PRODUCT_SWAPS_SCHEMA } from "../ai/schemas";
import { ApiError } from "../http";
import { E2E_COACH_ANSWER, E2E_PHOTO, E2E_PRODUCT_SWAPS } from "./fixtures";

/**
 * A model stand-in for e2e runs: fixed replies for the prompts app flows
 * check, chosen by the JSON schema the caller asks for. Everything else fails
 * like an unreachable model, which exercises the app's fallbacks.
 */
export function createScriptedAi(): Ai {
  const replies = new Map<unknown, unknown>([
    [COACH_ANSWER_SCHEMA, { answer: E2E_COACH_ANSWER }],
    [PHOTO_SCHEMA, E2E_PHOTO],
    [PRODUCT_SWAPS_SCHEMA, E2E_PRODUCT_SWAPS],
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
