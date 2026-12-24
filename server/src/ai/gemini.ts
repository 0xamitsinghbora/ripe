import { createHash } from "node:crypto";
import {
  ApiError as GeminiApiError,
  FileState,
  FinishReason,
  GoogleGenAI,
  MediaResolution as GeminiMediaResolution,
  ThinkingLevel as GeminiThinkingLevel,
  type Part,
} from "@google/genai";
import { ApiError } from "../http";
import { DEFAULT_TIMEOUT_MS, type Ai, type MediaResolution, type ThinkingLevel } from "./model";
import parseModelJson from "./parseModelJson";

const THINKING: Record<ThinkingLevel, GeminiThinkingLevel> = {
  minimal: GeminiThinkingLevel.MINIMAL,
  low: GeminiThinkingLevel.LOW,
  medium: GeminiThinkingLevel.MEDIUM,
  high: GeminiThinkingLevel.HIGH,
};
const RESOLUTION: Record<MediaResolution, GeminiMediaResolution> = {
  low: GeminiMediaResolution.MEDIA_RESOLUTION_LOW,
  medium: GeminiMediaResolution.MEDIA_RESOLUTION_MEDIUM,
  high: GeminiMediaResolution.MEDIA_RESOLUTION_HIGH,
};

const MAX_OUTPUT_TOKENS = 16_000;
const DEFAULT_TEMPERATURE = 0;
const VIDEO_FILE_POLL_MS = 2_000;
const VIDEO_FILE_MAX_WAIT_MS = 60_000;

type GeminiOptions = {
  /** From Google AI Studio (aistudio.google.com/apikey). The free tier needs no billing. */
  apiKey?: string;
  model: string;
  /** Defaults for every call; a call's own options win. Unset: the model's default. */
  thinking?: ThinkingLevel;
  mediaResolution?: MediaResolution;
  /** Use explicit Gemini context caching (`ai.caches.create`) for repeated large system instructions. */
  explicitCache?: boolean;
  /** Minimum character length before creating an explicit cachedContent (~1024+ tokens). */
  explicitCacheMinChars?: number;
  /** Explicit cache TTL string (default: "3600s"). */
  explicitCacheTtl?: string;
  /** Optional custom fetch transport (for tests). */
  fetch?: typeof fetch;
  /** Tokens each reply used, for cost reports (the photo eval). */
  onUsage?: (usage: TokenUsage) => void;
  /** Called when a model request fails with an ApiError. */
  onError?: (info: { errorCode: string; error: ApiError }) => void;
};

const DEFAULT_EXPLICIT_CACHE_MIN_CHARS = 3_600;
const DEFAULT_EXPLICIT_CACHE_TTL = "3600s";
const EXPLICIT_CACHE_REFRESH_MS = 50 * 60 * 1000;

/** Tokens one model call used. Thinking tokens are billed as output. */
export type TokenUsage = { inputTokens: number; outputTokens: number; thinkingTokens: number };

/**
 * Google Gemini through the Gemini API.
 *
 * The reply is constrained to JSON (`responseMimeType`) and, when the caller
 * passes one, to a JSON Schema (`responseJsonSchema`), so the reply's shape is
 * enforced rather than hoped for; the lenient parser stays as a second line
 * of defence.
 */
export function createGemini(options: GeminiOptions): Ai {
  // Created on first use, so the server still boots (and serves everything
  // that needs no model) without a key.
  let client: GoogleGenAI | null = null;
  const cachedPrefixState = new Map<string, { name: string; expiresAt: number } | "unsupported">();
  const cachedPrefixInFlight = new Map<string, Promise<string | undefined>>();
  const getClient = () => {
    if (!options.apiKey) throw new ApiError("ai_unavailable", "The model is not configured");
    return (client ??= new GoogleGenAI({
      apiKey: options.apiKey,
      ...(options.fetch ? { httpOptions: { fetch: options.fetch } } : {}),
    }));
  };

  async function resolveCachedContentName(systemInstruction?: string): Promise<string | undefined> {
    if (!options.explicitCache || !systemInstruction) return undefined;
    const minChars = options.explicitCacheMinChars ?? DEFAULT_EXPLICIT_CACHE_MIN_CHARS;
    if (systemInstruction.length < minChars) return undefined;

    const digest = createHash("sha256").update(`${options.model}\n${systemInstruction}`).digest("hex");
    const known = cachedPrefixState.get(digest);
    if (known === "unsupported") return undefined;
    if (known && known.expiresAt > Date.now()) return known.name;

    const existingFlight = cachedPrefixInFlight.get(digest);
    if (existingFlight) return existingFlight;

    const flight = (async () => {
      try {
        const created = await getClient().caches.create({
          model: options.model,
          config: {
            systemInstruction,
            ttl: options.explicitCacheTtl ?? DEFAULT_EXPLICIT_CACHE_TTL,
          },
        });
        if (created.name) {
          cachedPrefixState.set(digest, {
            name: created.name,
            expiresAt: Date.now() + EXPLICIT_CACHE_REFRESH_MS,
          });
          return created.name;
        }
      } catch (err) {
        if (err instanceof GeminiApiError && err.status === 400) {
          // Model/prefix too small or unsupported for explicit caching: remember so we don't retry per call.
          cachedPrefixState.set(digest, "unsupported");
        }
      }
      return undefined;
    })().finally(() => {
      cachedPrefixInFlight.delete(digest);
    });
    cachedPrefixInFlight.set(digest, flight);
    return flight;
  }

  return {
    async json(
      prompt,
      {
        images,
        videoUrls,
        videoFile,
        systemInstruction,
        timeoutMs = DEFAULT_TIMEOUT_MS,
        schema,
        temperature = DEFAULT_TEMPERATURE,
        maxOutputTokens = MAX_OUTPUT_TOKENS,
        thinking = options.thinking,
        mediaResolution = options.mediaResolution,
      } = {}
    ) {
      const cachedContentName = await resolveCachedContentName(systemInstruction);

      let uploadedFileName: string | undefined;
      let uploadedFilePart: Part | undefined;
      try {
        if (videoFile) {
          const uploaded = await getClient().files.upload({
            file: videoFile.path,
            config: { mimeType: videoFile.mimeType },
          });
          uploadedFileName = uploaded.name;
          let current = uploaded;
          const deadline = Date.now() + VIDEO_FILE_MAX_WAIT_MS;
          while (current.state === FileState.PROCESSING && current.name && Date.now() < deadline) {
            await new Promise((resolve) => setTimeout(resolve, VIDEO_FILE_POLL_MS));
            current = await getClient().files.get({ name: current.name });
          }
          if (current.state !== FileState.ACTIVE || !current.uri) {
            throw new ApiError("ai_unavailable", "Video could not be processed");
          }
          uploadedFilePart = {
            fileData: {
              fileUri: current.uri,
              mimeType: current.mimeType ?? videoFile.mimeType,
            },
          };
        }

        // Static text precedes dynamic media so shared prefixes stay cache-aligned.
        const parts: Part[] = [
          { text: prompt },
          ...(uploadedFilePart ? [uploadedFilePart] : []),
          ...(videoUrls ?? []).map(
            (fileUri): Part => ({
              fileData: { fileUri, mimeType: "video/mp4" },
            })
          ),
          ...(images ?? []).map(
            (image): Part => ({
              inlineData: { mimeType: image.mediaType, data: Buffer.from(image.data).toString("base64") },
            })
          ),
        ];

        const hasMedia = Boolean(images?.length ?? videoUrls?.length ?? uploadedFilePart);
        const effectiveResolution =
          mediaResolution ?? (videoUrls?.length ?? uploadedFilePart ? "low" : undefined);

        const generate = (withSchema: boolean, cachedName = cachedContentName) =>
          getClient().models.generateContent({
            model: options.model,
            contents: [{ role: "user", parts }],
            config: {
              ...(cachedName ? { cachedContent: cachedName } : systemInstruction ? { systemInstruction } : {}),
              temperature,
              responseMimeType: "application/json",
              ...(withSchema && schema ? { responseJsonSchema: schema } : {}),
              maxOutputTokens,
              ...(thinking ? { thinkingConfig: { thinkingLevel: THINKING[thinking] } } : {}),
              ...(effectiveResolution && hasMedia ? { mediaResolution: RESOLUTION[effectiveResolution] } : {}),
              httpOptions: {
                timeout: timeoutMs,
                ...(options.fetch ? { fetch: options.fetch } : {}),
              },
            },
          });

        let text: string | undefined;
        let finishReason: FinishReason | undefined;
        try {
          const generateWithFallback = async () => {
            try {
              return await generate(true);
            } catch (error) {
              if (cachedContentName && error instanceof GeminiApiError && (error.status === 400 || error.status === 404) && systemInstruction) {
                const digest = createHash("sha256").update(`${options.model}\n${systemInstruction}`).digest("hex");
                cachedPrefixState.delete(digest);
                return await generate(true, undefined);
              }
              if (schema && error instanceof GeminiApiError && error.status === 400) {
                // A schema the API won't take must not take the feature down with
                // it: retry once with JSON mode alone (the prompt still gives the shape).
                console.error("[ai] Gemini rejected the response schema; retrying without it", error.message);
                return await generate(false);
              }
              throw error;
            }
          };
          let response;
          const maxTransientRetries = 2;
          for (let attempt = 0; ; attempt++) {
            try {
              response = await generateWithFallback();
              break;
            } catch (error) {
              const transient =
                error instanceof GeminiApiError && (error.status === 502 || error.status === 503 || error.status === 504);
              if (!transient || attempt >= maxTransientRetries) throw error;
              const delayMs = 250 * (attempt + 1) + Math.floor(Math.random() * 150);
              await new Promise((resolve) => setTimeout(resolve, delayMs));
            }
          }
          text = response.text;
          finishReason = response.candidates?.at(0)?.finishReason;
          const usage = response.usageMetadata;
          options.onUsage?.({
            inputTokens: usage?.promptTokenCount ?? 0,
            outputTokens: usage?.candidatesTokenCount ?? 0,
            thinkingTokens: usage?.thoughtsTokenCount ?? 0,
          });
        } catch (error) {
          const apiError = toApiError(error);
          options.onError?.({ errorCode: apiError.code, error: apiError });
          throw apiError;
        }

        if (!text) {
          const blocked = finishReason === FinishReason.SAFETY || finishReason === FinishReason.PROHIBITED_CONTENT;
          const apiError = new ApiError("upstream_failed", blocked ? "The model declined this request" : "Model reply had no text");
          options.onError?.({ errorCode: apiError.code, error: apiError });
          throw apiError;
        }

        try {
          return parseModelJson(text);
        } catch {
          const apiError = new ApiError("upstream_failed", "Model returned invalid JSON");
          options.onError?.({ errorCode: apiError.code, error: apiError });
          throw apiError;
        }
      } catch (error) {
        if (error instanceof ApiError) throw error;
        const apiError = toApiError(error);
        options.onError?.({ errorCode: apiError.code, error: apiError });
        throw apiError;
      } finally {
        if (uploadedFileName) {
          try {
            await getClient().files.delete({ name: uploadedFileName });
          } catch (delErr) {
            console.warn("[ai] Failed to delete ephemeral Gemini file", uploadedFileName, delErr);
          }
        }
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
