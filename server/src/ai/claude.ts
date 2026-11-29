import Anthropic from "@anthropic-ai/sdk";
import { ApiError } from "../http";
import { DEFAULT_TIMEOUT_MS, type Ai } from "./model";
import parseModelJson from "./parseModelJson";

const MAX_TOKENS = 16_000;

export type ClaudeOptions = {
  /** Defaults to the SDK's credential lookup (ANTHROPIC_API_KEY, or an `ant auth login` profile). */
  apiKey?: string;
  model: string;
  effort: "low" | "medium" | "high" | "xhigh" | "max";
};

/**
 * Claude through the Anthropic Messages API.
 *
 * Prompts ask for a JSON object and the reply is parsed leniently, so the
 * existing prompts and their callers stay provider-neutral. Server-side
 * fallbacks are on: if the model declines a request, the API retries it on a
 * fallback model inside the same call instead of failing it.
 */
export function createClaude(options: ClaudeOptions): Ai {
  let client: Anthropic | null = null;
  // Created on first use, so the server still boots (and serves everything
  // that needs no model) when no credentials are configured.
  const getClient = () => (client ??= new Anthropic(options.apiKey ? { apiKey: options.apiKey } : {}));

  return {
    async json(prompt, { images, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
      const content: Anthropic.Beta.BetaContentBlockParam[] = [
        ...(images ?? []).map(
          (image): Anthropic.Beta.BetaImageBlockParam => ({
            type: "image",
            source: {
              type: "base64",
              media_type: image.mediaType,
              data: Buffer.from(image.data).toString("base64"),
            },
          })
        ),
        { type: "text", text: prompt },
      ];

      let response: Anthropic.Beta.BetaMessage;
      try {
        response = await getClient().beta.messages.create(
          {
            model: options.model,
            max_tokens: MAX_TOKENS,
            output_config: { effort: options.effort },
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
            messages: [{ role: "user", content }],
          },
          { timeout: timeoutMs }
        );
      } catch (error) {
        throw toApiError(error);
      }

      if (response.stop_reason === "refusal") {
        throw new ApiError("upstream_failed", "The model declined this request");
      }

      const text = response.content
        .flatMap((block) => (block.type === "text" ? [block.text] : []))
        .join("");
      if (!text) throw new ApiError("upstream_failed", "Model reply had no text");

      try {
        return parseModelJson(text);
      } catch {
        throw new ApiError("upstream_failed", "Model returned invalid JSON");
      }
    },
  };
}

function toApiError(error: unknown): ApiError {
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    console.error("[ai] Anthropic credentials rejected; set ANTHROPIC_API_KEY", error.message);
    return new ApiError("ai_unavailable", "The model is not configured");
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new ApiError("ai_unavailable", "The model is busy. Try again shortly.");
  }
  if (error instanceof Anthropic.APIConnectionError) {
    // Covers timeouts (APIConnectionTimeoutError extends it) and network failures.
    return new ApiError("ai_unavailable", "The model could not be reached");
  }
  if (error instanceof Anthropic.APIError) {
    const raw: unknown = error.status;
    const status = typeof raw === "number" ? raw : 500;
    console.error(`[ai] Anthropic API error ${String(status)}`, error.message);
    return new ApiError(status >= 500 ? "ai_unavailable" : "upstream_failed", "The model request failed");
  }
  // No credentials at all: the SDK throws a plain Error from the constructor or request.
  console.error("[ai] model call failed", error);
  return new ApiError("ai_unavailable", "The model is not configured");
}
