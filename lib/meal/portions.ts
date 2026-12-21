import { foodUnit } from "@/shared/food/foodUnits";

export const PORTION_SIZES = ["small", "medium", "large"] as const;
export type PortionSize = (typeof PORTION_SIZES)[number];

export const PORTION_SIZE_LABELS: Record<PortionSize, string> = { small: "Small", medium: "Medium", large: "Large" };

/** Across, in cm. */
const DIAMETER_CM: Record<PortionSize, number> = { small: 15, medium: 18, large: 22 };

/** Flat breads made at home, the same thickness at any size. Medium is the size `foodUnit` counts. */
const FLAT_BREADS = [
  { pattern: /\b(?:roti|rotis|chapati|chapatis|phulka|phulkas)\b/i, key: "roti", plural: "rotis" },
  { pattern: /\b(?:paratha|parathas)\b/i, key: "paratha", plural: "parathas" },
  { pattern: /\b(?:thepla|theplas)\b/i, key: "thepla", plural: "theplas" },
] as const;

export type SizedFood = { key: string; plural: string };

/** The food whose size can be picked from pictures, or null. */
export function sizedFood(name: string): SizedFood | null {
  const unit = foodUnit(name);
  if (unit.unit !== "piece") return null;
  const bread = FLAT_BREADS.find((b) => b.pattern.test(name));
  return bread ? { key: bread.key, plural: bread.plural } : null;
}

export type SizeOption = { size: PortionSize; cm: number; grams: number };

/** The three sizes with the grams of one piece: the same thickness, so weight goes with the area. */
export function sizeOptions(name: string): SizeOption[] {
  const medium = foodUnit(name).gramsPerUnit;
  return PORTION_SIZES.map((size) => ({
    size,
    cm: DIAMETER_CM[size],
    grams: Math.round(medium * (DIAMETER_CM[size] / DIAMETER_CM.medium) ** 2),
  }));
}

/** Pieces and size a weight most likely is, nearest to whole pieces; a tie goes to `preferred`. */
export function sizeOf(name: string, grams: number, preferred: PortionSize = "medium"): { size: PortionSize; count: number } {
  const options = sizeOptions(name);
  const order = [...options].sort((a, b) => Number(b.size === preferred) - Number(a.size === preferred));
  let best = { size: preferred, count: 1, off: Infinity };
  for (const { size, grams: one } of order) {
    const count = Math.max(1, Math.round(grams / one));
    const off = Math.abs(grams - count * one);
    if (off < best.off) best = { size, count, off };
  }
  return { size: best.size, count: best.count };
}

export type HandyMeasure = { key: "katori" | "glass" | "tbsp" | "palm"; name: string; amount: string; grams: number };

const KATORI_ML: HandyMeasure = { key: "katori", name: "1 katori", amount: "150 ml", grams: 150 };
const KATORI_G: HandyMeasure = { key: "katori", name: "1 katori", amount: "about 150 g", grams: 150 };
const GLASS: HandyMeasure = { key: "glass", name: "1 glass", amount: "250 ml", grams: 250 };
const TBSP_ML: HandyMeasure = { key: "tbsp", name: "1 tbsp", amount: "15 ml", grams: 15 };
const TBSP_G: HandyMeasure = { key: "tbsp", name: "1 tbsp", amount: "about 15 g", grams: 15 };
const PALM: HandyMeasure = { key: "palm", name: "1 palm", amount: "about 100 g", grams: 100 };

const GRAIN_DISH = /\b(?:poha|upma|rice|khichdi|oats|daliya|dalia|biryani|pulao|noodles|pasta|sabudana|muesli|cereal)\b/i;

/** Amounts measured with what's in the kitchen. None for foods that are counted. */
export function handyMeasures(name: string): HandyMeasure[] {
  const unit = foodUnit(name);
  if (unit.unit === "ml") {
    return [GLASS, KATORI_ML, TBSP_ML].map((m) => ({ ...m, grams: Math.round(m.grams * unit.gramsPerUnit) }));
  }
  if (unit.unit !== "g") return [];
  return GRAIN_DISH.test(name) ? [KATORI_G, TBSP_G] : [KATORI_G, PALM, TBSP_G];
}
