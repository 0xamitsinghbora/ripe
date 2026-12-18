import type { ProductCheckRequest, ProductCheckResponse } from "@/shared/api";
import type { ProductSwap } from "@/shared/nutrition/productSwaps";
import { basicOfflineProductVerdict, type ProductFacts, type ProductVerdict, type VerdictProfile } from "@/shared/nutrition/productVerdict";
import { isAuthRequiredError } from "../auth/authHelpers";

export type EvaluatedProduct = {
  verdict: ProductVerdict;
  swaps: ProductSwap[];
  requiresAuth?: boolean;
};

/**
 * Evaluates a scanned product on the server (full Nutri-Score + swaps), falling
 * back to a minimal diet/allergy safety check only when the server is unreachable.
 */
export async function evaluateProductCheck(
  facts: ProductFacts,
  profile: VerdictProfile,
  includeAiSwaps: boolean,
  fetchCheck: (body: ProductCheckRequest) => Promise<ProductCheckResponse>,
): Promise<EvaluatedProduct> {
  try {
    const res = await fetchCheck({ product: facts, profile, includeAiSwaps });
    return { verdict: res.verdict, swaps: res.swaps };
  } catch (error) {
    return {
      verdict: basicOfflineProductVerdict(facts, profile),
      swaps: [],
      ...(isAuthRequiredError(error) ? { requiresAuth: true } : {}),
    };
  }
}
