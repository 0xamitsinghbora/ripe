import { normalizeSkinConcerns, type SkinConcern } from "../domain";
import type { SkinClimate, SkinStepKind, SkinToneBand } from "./skinRoutine";

export type SkinBudgetTier = "budget" | "mid" | "premium";

/** Reserved extension point for curated branded product recommendations in v2 (ADR-004). */
export type SkinBrandedProduct = {
  id: string;
  brand: string;
  name: string;
  budgetTier: SkinBudgetTier;
  notes?: string;
};

export type SkinProductSpec = {
  stepKind: SkinStepKind;
  title: string;
  texture: string;
  lookFor: string[];
  avoid: string[];
  budgetHint: Record<SkinBudgetTier, string>;
  /** Empty in v1; populated by curated non-sponsored catalog in v2. */
  recommendedProducts?: SkinBrandedProduct[];
};

const BUDGET_RANGES: Record<SkinStepKind, Record<SkinBudgetTier, string>> = {
  cleanser: {
    budget: "Under ₹350 (~$5)",
    mid: "₹350–₹800 (~$6–$12)",
    premium: "₹800+ (~$15+)",
  },
  treatment: {
    budget: "Under ₹500 (~$7)",
    mid: "₹500–₹1,200 (~$8–$18)",
    premium: "₹1,200+ (~$20+)",
  },
  moisturiser: {
    budget: "Under ₹400 (~$6)",
    mid: "₹400–₹1,000 (~$7–$15)",
    premium: "₹1,000+ (~$18+)",
  },
  sunscreen: {
    budget: "Under ₹450 (~$7)",
    mid: "₹450–₹950 (~$8–$15)",
    premium: "₹950+ (~$18+)",
  },
};

/**
 * Deterministic v1 ingredient-spec & texture recommender per routine step.
 * No branded products or fairness/bleaching claims in v1.
 */
export function productSpecsFor(
  raw: readonly SkinConcern[] | undefined,
  options?: {
    maternity?: boolean;
    climate?: SkinClimate;
    toneBand?: SkinToneBand;
    fragranceFree?: boolean;
  },
): SkinProductSpec[] {
  const concerns = normalizeSkinConcerns(raw);
  const has = (c: SkinConcern) => concerns.includes(c);
  const isSensitive = has("sensitive");
  const isAcne = has("acne");
  const isOily = has("oily");
  const isDry = has("dry");
  const isPigmentation = has("pigmentation");
  const isDull = has("dull");
  const isHumid = options?.climate === "humid";
  const isMaternity = options?.maternity === true;
  const preferFragranceFree = isSensitive || options?.fragranceFree === true;
  const isDeepTone = options?.toneBand === "deep";

  const cleanser: SkinProductSpec = {
    stepKind: "cleanser",
    title: "Cleanser",
    texture: isDry && !isOily ? "Non-foaming lotion or cream" : isSensitive ? "Mild soap-free gel/lotion" : "Gentle gel or light foam",
    lookFor: preferFragranceFree
      ? ["Fragrance-free", "pH balanced (5–6)", "Glycerin or oat extract"]
      : isAcne || isOily
        ? ["Mild surfactants (coco-glucoside)", "Glycerin", "Non-stripping finish"]
        : ["Glycerin", "Ceramides or panthenol", "Soap-free base"],
    avoid: preferFragranceFree
      ? ["Fragrance / parfum", "Essential oils", "Harsh sulfates (SLS)", "Menthol"]
      : ["Physical walnut/apricot scrubs", "Squeaky-tight finish", "Strong alcohol"],
    budgetHint: BUDGET_RANGES.cleanser,
  };

  const treatmentLookFor = isAcne && isPigmentation
    ? ["Azelaic acid 10%", "Niacinamide 4–5%", "Soothing panthenol or allantoin"]
    : isAcne
      ? isMaternity
        ? ["Azelaic acid 10%", "Niacinamide 4–5%", "Gentle soothing base"]
        : ["Niacinamide 4–5% (AM)", "Salicylic acid 2% or BP 2.5% (PM)", "Alcohol-free vehicle"]
      : isPigmentation || isDull
        ? ["Gentle Vitamin C derivative or 10% azelaic acid", "Alpha arbutin or licorice extract", "Air-tight/opaque packaging"]
        : ["Niacinamide 4–5%", "Panthenol or zinc PCA"];

  const treatmentAvoid = isMaternity
    ? ["Retinoids / retinol", "High-% salicylic acid without doctor sign-off", "Fragrance"]
    : isSensitive
      ? ["Leave-on acids", "Retinoids", "Added fragrance & citrus oils"]
      : ["Layering two strong acids at once", "Fragrance / drying alcohol", "DIY lemon or baking soda"];

  const treatment: SkinProductSpec = {
    stepKind: "treatment",
    title: "Targeted Serum",
    texture: isHumid || isOily ? "Water-light serum" : "Lightweight serum or gel-cream",
    lookFor: treatmentLookFor,
    avoid: treatmentAvoid,
    budgetHint: BUDGET_RANGES.treatment,
  };

  const moisturiser: SkinProductSpec = {
    stepKind: "moisturiser",
    title: "Moisturiser",
    texture: isDry && !isOily
      ? "Cream with barrier lipids"
      : isHumid || isOily || isAcne
        ? "Oil-free gel or light fluid"
        : "Everyday lotion or gel-cream",
    lookFor: isSensitive
      ? ["Ceramides, cholesterol, squalane", "Fragrance-free", "Panthenol or colloidal oatmeal"]
      : isAcne || isOily
        ? ["Non-comedogenic label", "Glycerin or hyaluronic acid", "Niacinamide"]
        : ["Ceramides", "Glycerin", "Shea butter or squalane (dry patches)"],
    avoid: isAcne || isOily
      ? ["Heavy coconut oil or cocoa butter", "Isopropyl myristate", "Strong fragrance"]
      : ["Fragrance / essential oils", "Alcohol denat. high on the list"],
    budgetHint: BUDGET_RANGES.moisturiser,
  };

  const sunscreen: SkinProductSpec = {
    stepKind: "sunscreen",
    title: "Sunscreen",
    texture: isHumid || isOily || isAcne
      ? "Matte/fluid gel SPF (no heavy cast)"
      : isDry
        ? "Hydrating cream or fluid SPF"
        : "Comfortable fluid SPF for daily wear",
    lookFor: preferFragranceFree
      ? ["Broad spectrum SPF 30–50 PA++++", "Fragrance-free", ...(isDeepTone ? ["Invisible/sheer finish (no cast)"] : ["Mineral (zinc oxide) if chemical stings"])]
      : [
          "Broad spectrum SPF 30–50 PA++++",
          ...(isDeepTone ? ["Invisible gel/fluid (no white cast)"] : ["Modern UVA+UVB filters"]),
          "Easy 2-finger application",
        ],
    avoid: preferFragranceFree
      ? ["Added perfume / citrus oils", "Drying alcohol", "Low SPF (<30)"]
      : ["Low SPF (<30)", "Heavy white cast you skip applying"],
    budgetHint: BUDGET_RANGES.sunscreen,
  };

  return isSensitive ? [cleanser, moisturiser, sunscreen] : [cleanser, treatment, moisturiser, sunscreen];
}
