import { normalizeSkinConcerns, type SkinConcern } from "../domain";

export type SkinMicro = "zinc" | "omega3" | "vitaminC" | "vitaminA" | "vitaminE";

export type SkinFoodFocus = {
  /** Prefer high-fibre, low-GI carbs; gently penalise refined sugary carbs. */
  lowGi: boolean;
  /** Small nudge against liquid milk only; never curd, dahi, paneer or cheese. */
  milkSoftPenalty: boolean;
  /** Micronutrients to favour in the existing micro-focus scorer. */
  boostMicros: SkinMicro[];
  /** Short plain-language lines for the "How your plan helps" section. */
  reasons: string[];
};

export const SKIN_CONCERN_COPY: Record<SkinConcern, { label: string; subtitle: string }> = {
  acne: { label: "Breakouts", subtitle: "Spots, pimples, clogged pores" },
  oily: { label: "Oily skin", subtitle: "Shiny by midday" },
  dry: { label: "Dry skin", subtitle: "Tight, flaky or rough" },
  dull: { label: "Dull skin", subtitle: "Tired, uneven glow" },
  pigmentation: { label: "Dark spots", subtitle: "Marks, uneven tone, tan" },
  sensitive: { label: "Sensitive skin", subtitle: "Stings, reddens easily" },
};

const MICRO_ORDER: readonly SkinMicro[] = ["zinc", "omega3", "vitaminC", "vitaminA", "vitaminE"];

/**
 * Pure food-focus rules for skin concerns. Never cuts a food group, never
 * changes calories/macros/water targets, and keeps evidence language honest.
 */
export function skinFoodFocus(raw: readonly SkinConcern[] | undefined): SkinFoodFocus {
  const concerns = normalizeSkinConcerns(raw);
  const has = (c: SkinConcern) => concerns.includes(c);

  const lowGi = has("acne") || has("oily");
  const milkSoftPenalty = has("acne");
  const micros = new Set<SkinMicro>();
  const reasons: string[] = [];

  if (has("acne")) {
    micros.add("zinc");
    micros.add("omega3");
  }
  if (has("oily")) {
    micros.add("zinc");
  }
  if (has("dry")) {
    micros.add("omega3");
    micros.add("vitaminE");
  }
  if (has("dull")) {
    micros.add("vitaminC");
    micros.add("vitaminA");
  }
  if (has("pigmentation")) {
    micros.add("vitaminC");
  }

  if (has("acne")) {
    reasons.push("More whole grains and dal, fewer refined carbs: moderate evidence this may help breakouts.");
    reasons.push("Slightly less liquid milk when other protein fits; curd, dahi and paneer stay in your plan.");
  } else if (has("oily")) {
    reasons.push("More steady, higher-fibre carbs and zinc-rich foods: early evidence suggests this may help oily skin.");
  }
  if (has("dry")) {
    reasons.push("Omega-3 and vitamin E foods support your skin barrier, though food evidence is limited.");
  }
  if (has("dull")) {
    reasons.push("Vitamin C and vitamin A from fruit and veg: modest support for overall skin tone.");
  }
  if (has("pigmentation")) {
    reasons.push("Vitamin C foods are favoured, though daily sunscreen matters far more than food for dark spots.");
  }
  if (has("sensitive") && reasons.length === 0) {
    reasons.push("No food changes for sensitive skin—calm, fragrance-free skincare makes the bigger difference.");
  }

  return {
    lowGi,
    milkSoftPenalty,
    boostMicros: MICRO_ORDER.filter((m) => micros.has(m)),
    reasons: reasons.slice(0, 4),
  };
}

/**
 * Matches liquid dairy milk only (e.g. "Toned Milk (Glass)", "Sattu Shake
 * (Roasted Gram with Milk)"), never paneer, curd, dahi, cheese, buttermilk,
 * chai, or plant milks.
 */
export function isLiquidMilkFood(name: string): boolean {
  if (!/\bmilk\b/i.test(name)) return false;
  if (/\b(?:paneer|curd|dahi|yogurt|yoghurt|cheese|buttermilk|chaas|lassi|whey|ghee|butter|cream|chai|tea|coffee)\b/i.test(name)) {
    return false;
  }
  if (/\b(?:almond|soy|soya|oat|coconut|rice|cashew|hemp)\s+milk\b/i.test(name)) {
    return false;
  }
  return true;
}
