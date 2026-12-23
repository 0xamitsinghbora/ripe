import type { ProductCheckRequest, ProductCheckResponse, ProductSwapsRequest, ProductSwapsResponse } from "../../../shared/api";
import { DAY_MS, fnv1a32, normalizeName } from "../../../shared/math";
import { ingredientConflicts } from "../../../shared/nutrition/ingredientConflicts";
import type { ProductSwap } from "../../../shared/nutrition/productSwaps";
import type { ProductVerdict } from "../../../shared/nutrition/productVerdict";
import { fallbackSwaps } from "../nutrition/productSwaps";
import { productVerdict } from "../nutrition/productVerdict";
import type { Ai } from "../ai/model";
import { productSwapsPrompt } from "../ai/prompts";
import { PRODUCT_SWAPS_SCHEMA } from "../ai/schemas";
import { coalesceLookup, type LookupCache } from "./cache";

const MAX_SWAPS = 3;
const SWAPS_CACHE_MS = 30 * DAY_MS;

export function swapsCacheKey(request: ProductSwapsRequest, verdict: ProductVerdict): string {
  const { product, profile } = request;
  const concerns = [...verdict.concerns].sort().join(",");
  const allergies = [...(profile.allergies ?? [])].sort().join(",");
  const conditions = [...(profile.conditions ?? [])].sort().join(",");
  const fingerprint = [
    normalizeName(product.name),
    product.liquid ? "1" : "0",
    normalizeName(product.ingredientsText ?? ""),
    verdict.level,
    concerns,
    profile.goal ?? "",
    profile.diet ?? "",
    conditions,
    allergies,
  ].join("|");
  return `product-swaps:v1:${fnv1a32(fingerprint)}`;
}

/** The model's swaps, cleaned: well-formed, short, and none the person can't have. */
function readSwaps(raw: unknown, request: ProductSwapsRequest): ProductSwap[] {
  if (!raw || typeof raw !== "object" || !("swaps" in raw) || !Array.isArray(raw.swaps)) return [];
  const { diet, allergies = [] } = request.profile;
  const out: ProductSwap[] = [];
  for (const item of raw.swaps as unknown[]) {
    if (!item || typeof item !== "object") continue;
    const name = "name" in item && typeof item.name === "string" ? item.name.trim().slice(0, 80) : "";
    const why = "why" in item && typeof item.why === "string" ? item.why.trim().slice(0, 200) : "";
    if (!name || !why) continue;
    // The prompt says so too; this holds when the model forgets.
    const clash = ingredientConflicts(`${name}. ${why}`, diet, allergies);
    if (clash.diet.length > 0 || clash.allergies.length > 0) continue;
    out.push({ name, why });
    if (out.length === MAX_SWAPS) break;
  }
  return out;
}

/**
 * Swaps for a packaged food: the model's, for this exact product, or the
 * shared fallback list when the model is down, busy or says nothing usable.
 */
export async function suggestProductSwaps(
  ai: Ai,
  request: ProductSwapsRequest,
  beforeModelCall: () => void | Promise<void>,
  cache?: LookupCache
): Promise<ProductSwapsResponse> {
  const verdict = productVerdict(request.product, request.profile);
  if (verdict.level === "good") return { swaps: [], generatedByModel: false };

  const key = cache ? swapsCacheKey(request, verdict) : null;
  const compute = async (): Promise<ProductSwap[]> => {
    await beforeModelCall();
    const raw = await ai.json(productSwapsPrompt(request.product, verdict, request.profile), {
      schema: PRODUCT_SWAPS_SCHEMA,
      maxOutputTokens: 1024,
    });
    return readSwaps(raw, request);
  };

  try {
    const swaps =
      cache && key
        ? await coalesceLookup(cache, key, SWAPS_CACHE_MS, compute, (list) => list.length > 0)
        : await compute();
    if (swaps.length > 0) return { swaps, generatedByModel: true };
  } catch {
    // Rate limit or model outage: the fallback still answers.
  }
  return { swaps: fallbackSwaps(request.product, verdict, request.profile), generatedByModel: false };
}

/**
 * Server-authoritative product evaluation + curated/AI swaps in a single call.
 * When `includeAiSwaps` is false (e.g. barcode scans), returns deterministic
 * curated swaps with zero Gemini calls.
 */
export async function checkProduct(
  ai: Ai,
  request: ProductCheckRequest,
  beforeModelCall: () => void | Promise<void>,
  cache?: LookupCache,
): Promise<ProductCheckResponse> {
  const verdict = productVerdict(request.product, request.profile);
  if (verdict.level === "good") {
    return { verdict, swaps: [], generatedByModel: false };
  }
  if (request.includeAiSwaps === false) {
    return {
      verdict,
      swaps: fallbackSwaps(request.product, verdict, request.profile),
      generatedByModel: false,
    };
  }
  const swapsResult = await suggestProductSwaps(
    ai,
    { product: request.product, profile: request.profile },
    beforeModelCall,
    cache,
  );
  return { verdict, ...swapsResult };
}
