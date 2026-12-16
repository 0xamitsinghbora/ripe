import type { ProductFacts, ProductVerdict, VerdictConcern, VerdictProfile } from "./productVerdict";

/**
 * Something to have instead. The model writes these for the exact product
 * (server); this list is the fallback when it can't, so the screen never
 * comes up empty: offline, or the model down.
 */
export type ProductSwap = { name: string; why: string };

/** What a swap is made of, checked against the person's diet and allergies. */
type Contains = "dairy" | "nuts" | "gluten" | "soy";

type FallbackSwap = ProductSwap & {
  fixes: VerdictConcern[];
  /** A drink for a drink, a snack for a snack. */
  drink: boolean;
  contains: Contains[];
};

const FALLBACK_SWAPS: readonly FallbackSwap[] = [
  { name: "Nimbu pani without sugar", why: "Just as refreshing, with no added sugar.", fixes: ["sugar", "calories", "refinedCarbs"], drink: true, contains: [] },
  { name: "Plain chaas", why: "Cooling, with protein and almost no sugar.", fixes: ["sugar", "calories", "saturatedFat"], drink: true, contains: ["dairy"] },
  { name: "Tender coconut water", why: "Naturally sweet, far less sugar than a soft drink.", fixes: ["sugar", "salt"], drink: true, contains: [] },
  { name: "Plain soda with lime", why: "The fizz without the sugar.", fixes: ["sugar", "calories"], drink: true, contains: [] },
  { name: "Roasted chana", why: "Crunchy, high in protein and fibre, little fat.", fixes: ["saturatedFat", "transFat", "calories", "refinedCarbs", "sugar"], drink: false, contains: [] },
  { name: "Roasted makhana with a pinch of salt", why: "Light and crunchy, with far less fat and salt.", fixes: ["salt", "saturatedFat", "transFat", "calories"], drink: false, contains: [] },
  { name: "A piece of fresh fruit", why: "Sweet, with fibre that slows the sugar down.", fixes: ["sugar", "calories", "saturatedFat", "transFat"], drink: false, contains: [] },
  { name: "Plain curd with fruit", why: "Protein and natural sweetness, no added sugar.", fixes: ["sugar", "refinedCarbs"], drink: false, contains: ["dairy"] },
  { name: "Sprouts chaat", why: "Filling protein and fibre for few calories.", fixes: ["calories", "refinedCarbs", "salt"], drink: false, contains: [] },
  { name: "A small handful of unsalted nuts", why: "Healthy fats and protein, no added salt.", fixes: ["salt", "transFat", "refinedCarbs", "sugar"], drink: false, contains: ["nuts"] },
  { name: "Ragi or jowar snacks", why: "Whole grains with more fibre than maida.", fixes: ["refinedCarbs"], drink: false, contains: [] },
  { name: "Roasted soya nuts", why: "High in protein, roasted not fried.", fixes: ["saturatedFat", "transFat", "calories"], drink: false, contains: ["soy"] },
];

const ALLERGY_CONTAINS: Partial<Record<string, Contains>> = { lactose: "dairy", nuts: "nuts", gluten: "gluten", soy: "soy" };

function avoided(profile: VerdictProfile): Set<Contains> {
  const out = new Set<Contains>();
  for (const allergy of profile.allergies ?? []) {
    const contains = ALLERGY_CONTAINS[allergy];
    if (contains) out.add(contains);
  }
  if (profile.diet === "vegan") out.add("dairy");
  return out;
}

/** Up to three swaps that fix the verdict's concerns and suit the person. */
export function fallbackSwaps(facts: ProductFacts, verdict: ProductVerdict, profile: VerdictProfile): ProductSwap[] {
  if (verdict.level === "good") return [];
  const skip = avoided(profile);
  const drink = facts.liquid === true;
  // Diet and allergy alone say nothing about what to eat instead: a light snack.
  const concerns: VerdictConcern[] = verdict.concerns.filter((c) => c !== "diet" && c !== "allergy");
  const wanted: VerdictConcern[] = concerns.length > 0 ? concerns : ["calories"];
  return FALLBACK_SWAPS.filter((s) => s.drink === drink && !s.contains.some((c) => skip.has(c)))
    .map((s) => ({ swap: s, hits: s.fixes.filter((f) => wanted.includes(f)).length }))
    .filter(({ hits }) => hits > 0)
    // Most concerns fixed first; the list order breaks ties.
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 3)
    .map(({ swap }) => ({ name: swap.name, why: swap.why }));
}
