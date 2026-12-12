import type { Macros, MealItem, Nutrients } from "@/shared/domain";

/**
 * How much oil or ghee went into a dish (ISS-040). No photo can see inside a
 * curry, so oil-heavy dishes ask with a one-tap Light / Medium / Heavy pill.
 * Medium is the food table's own recipe; light takes about a teaspoon of fat
 * per 100 g off it, heavy (restaurant, dhaba, extra tadka) adds about two.
 */
export type OilLevel = "light" | "medium" | "heavy";

export const OIL_LEVELS: readonly OilLevel[] = ["light", "medium", "heavy"];

/** Fat per 100 g added to the table value at each level, in grams. */
export const OIL_FAT_DELTA_G: Record<OilLevel, number> = { light: -4, medium: 0, heavy: 8 };

// Ghee, butter and cream are about half saturated; refined oil much less.
const SATURATED_SHARE = 0.45;
const MONO_SHARE = 0.35;
const POLY_SHARE = 0.2;
const FAT_KCAL = 9;

/** Cooked Indian dishes whose fat swings with who cooks them. */
const OILY_DISH =
  /\b(curry|masala|biryani|biriyani|pulao|makhani|korma|kadhai|kadai|karahi|kofta|keema|qeema|chole|chana|rajma|dal|daal|dhal|tadka|paneer|tikka|jalfrezi|do pyaza|bhuna|nihari|rogan josh|saag|palak|sabzi|sabji|bhaji|aloo|gobi|malai|butter chicken|haleem|paratha|parantha|parotta|thepla|stir[- ]?fr(y|ied)|fried rice|noodles|chowmein|bhurji|poriyal|thoran|usal)\b/i;

/** Ready-to-eat or drinks that share a word with a curry ("masala chai", "chana sattu"). */
const NOT_OILY =
  /\b(chai|tea|coffee|chaas|lassi|buttermilk|milk|juice|soda|raw|roasted|sprouted|sprouts|chaat|salad|papad|chips|sattu|flour|besan|powder|seeds?)\b/i;

/** True for a logged dish the oil pill applies to. */
export function hasOilChoice(name: string): boolean {
  return OILY_DISH.test(name) && !NOT_OILY.test(name);
}

/** The item's current level (absent means medium, the table value). */
export function oilLevelOf(item: Pick<MealItem, "oil">): OilLevel {
  return item.oil?.level ?? "medium";
}

/**
 * The item's per-100 g numbers at the given oil level. Unchanged when it's
 * already there. The fat the old level added is taken back exactly first,
 * so going back to medium restores the table numbers. Light never takes
 * fat below zero.
 */
export function withOilLevel<T extends Pick<MealItem, "macrosPer100g" | "nutrientsPer100g" | "oil">>(item: T, level: OilLevel): T {
  if (oilLevelOf(item) === level) return item;
  const applied = item.oil?.fatG ?? 0;
  const tableFat = item.macrosPer100g.fat - applied;
  const fatG = Math.max(OIL_FAT_DELTA_G[level], -tableFat);
  const delta = fatG - applied;

  const macrosPer100g: Macros = {
    ...item.macrosPer100g,
    fat: round1(item.macrosPer100g.fat + delta),
    calories: round1(item.macrosPer100g.calories + delta * FAT_KCAL),
  };
  const fats = item.nutrientsPer100g.fats;
  const nutrientsPer100g: Nutrients = {
    ...item.nutrientsPer100g,
    fats: {
      ...fats,
      total: nonNegative(fats.total + delta),
      saturated: nonNegative(fats.saturated + delta * SATURATED_SHARE),
      monounsaturated: nonNegative(fats.monounsaturated + delta * MONO_SHARE),
      polyunsaturated: nonNegative(fats.polyunsaturated + delta * POLY_SHARE),
    },
  };
  return { ...item, macrosPer100g, nutrientsPer100g, oil: level === "medium" ? undefined : { level, fatG: round1(fatG) } };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function nonNegative(n: number): number {
  return Math.max(0, round1(n));
}
