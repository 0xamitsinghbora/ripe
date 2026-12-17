import type { ProductSwapsRequest, ProductSwapsResponse } from "../../../shared/api";
import { ingredientConflicts } from "../../../shared/nutrition/ingredientConflicts";
import { fallbackSwaps, type ProductSwap } from "../../../shared/nutrition/productSwaps";
import { productVerdict } from "../../../shared/nutrition/productVerdict";
import type { Ai } from "../ai/model";
import { productSwapsPrompt } from "../ai/prompts";
import { PRODUCT_SWAPS_SCHEMA } from "../ai/schemas";

const MAX_SWAPS = 3;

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
  beforeModelCall: () => void | Promise<void>
): Promise<ProductSwapsResponse> {
  const verdict = productVerdict(request.product, request.profile);
  if (verdict.level === "good") return { swaps: [], generatedByModel: false };
  try {
    await beforeModelCall();
    const raw = await ai.json(productSwapsPrompt(request.product, verdict, request.profile), {
      schema: PRODUCT_SWAPS_SCHEMA,
    });
    const swaps = readSwaps(raw, request);
    if (swaps.length > 0) return { swaps, generatedByModel: true };
  } catch {
    // Rate limit or model outage: the fallback still answers.
  }
  return { swaps: fallbackSwaps(request.product, verdict, request.profile), generatedByModel: false };
}
