import type { ProductSwapsRequest, ProductSwapsResponse } from "@/shared/api";
import { fallbackSwaps, type ProductSwap } from "@/shared/nutrition/productSwaps";
import type { ProductFacts, ProductVerdict, VerdictProfile } from "@/shared/nutrition/productVerdict";

/**
 * Swaps for a product: the server's (written by the model for this pack), or
 * the shared list when the server can't be reached. Never throws, so the
 * screen always has something to show.
 */
export async function loadProductSwaps(
  facts: ProductFacts,
  verdict: ProductVerdict,
  profile: VerdictProfile,
  fetchSwaps?: (body: ProductSwapsRequest) => Promise<ProductSwapsResponse>
): Promise<ProductSwap[]> {
  if (verdict.level === "good") return [];
  if (fetchSwaps) {
    try {
      const { swaps } = await fetchSwaps({ product: facts, profile });
      if (swaps.length > 0) return swaps;
    } catch {
      // Offline or the server is down: the shared list below.
    }
  }
  return fallbackSwaps(facts, verdict, profile);
}
