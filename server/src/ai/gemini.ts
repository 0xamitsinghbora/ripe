import { ApiError as GeminiApiError, FinishReason, GoogleGenAI, type Part } from "@google/genai";
import { ApiError } from "../http";
import { DEFAULT_TIMEOUT_MS, type Ai } from "./model";
import parseModelJson from "./parseModelJson";

const MAX_OUTPUT_TOKENS = 16_000;

export type GeminiOptions = {
  /** From Google AI Studio (aistudio.google.com/apikey). The free tier needs no billing. */
  apiKey?: string;
  model: string;
};

/**
 * Google Gemini through the Gemini API.
 *
 * The reply is constrained to JSON (`responseMimeType`), so the prompts'
 * "respond with ONLY a JSON object" is enforced rather than hoped for; the
 * lenient parser stays as a second line of defence.
 */
export function createGemini(options: GeminiOptions): Ai {
  // Created on first use, so the server still boots (and serves everything
  // that needs no model) without a key.
  let client: GoogleGenAI | null = null;
  const getClient = () => {
    if (!options.apiKey) throw new ApiError("ai_unavailable", "The model is not configured");
    return (client ??= new GoogleGenAI({ apiKey: options.apiKey }));
  };

  return {
    async json(prompt, { images, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
      const parts: Part[] = [
        ...(images ?? []).map(
          (image): Part => ({
            inlineData: { mimeType: image.mediaType, data: Buffer.from(image.data).toString("base64") },
          })
        ),
        { text: prompt },
      ];

      let text: string | undefined;
      let finishReason: FinishReason | undefined;
      try {
        const response = await getClient().models.generateContent({
          model: options.model,
          contents: [{ role: "user", parts }],
          config: {
            responseMimeType: "application/json",
            maxOutputTokens: MAX_OUTPUT_TOKENS,
            httpOptions: { timeout: timeoutMs },
          },
        });
        text = response.text;
        finishReason = response.candidates?.at(0)?.finishReason;
      } catch (error) {
        throw toApiError(error);
      }

      if (!text) {
        const blocked = finishReason === FinishReason.SAFETY || finishReason === FinishReason.PROHIBITED_CONTENT;
        throw new ApiError("upstream_failed", blocked ? "The model declined this request" : "Model reply had no text");
      }

      try {
        return parseModelJson(text);
      } catch {
        throw new ApiError("upstream_failed", "Model returned invalid JSON");
      }
    },
  };
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof GeminiApiError) {
    if (error.status === 401 || error.status === 403) {
      console.error("[ai] Gemini API key rejected; check GEMINI_API_KEY", error.message);
      return new ApiError("ai_unavailable", "The model is not configured");
    }
    if (error.status === 429) {
      // On the free tier this is the per-minute or per-day quota.
      return new ApiError("ai_unavailable", "The model is busy. Try again shortly.");
    }
    console.error(`[ai] Gemini API error ${String(error.status)}`, error.message);
    return new ApiError(error.status >= 500 ? "ai_unavailable" : "upstream_failed", "The model request failed");
  }
  // Network failures and timeouts.
  console.error("[ai] model call failed", error);
  return new ApiError("ai_unavailable", "The model could not be reached");
}
