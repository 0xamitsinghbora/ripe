import { formatMoneyWhole } from "@/shared/math";
import type { CulinaryPreference, DietaryPreference } from "@/shared/plans";
import { getLocalizedBudgetOptions, getUserLocaleInfo } from "@/lib/units/localization";

/** Display labels for meal-plan preferences. The plan generator itself runs on the server. */

const INDIAN_DEFAULT_DESC =
  "Whole wheat roti, dals, chole, rajma, paneer, curd, khichdi, poha & wholesome desi staples.";
const INDIAN_VEGAN_DESC =
  "Whole wheat roti, dals, chole, rajma, tofu, khichdi, poha & seasonal sabzi.";

/**
 * Returns human-readable metadata for Indian cuisine. With a diet,
 * the description's example foods are ones that diet eats.
 */
export function getCulinaryMeta(diet?: DietaryPreference): {
  id: CulinaryPreference;
  label: string;
  shortLabel: string;
  description: string;
  flag: string;
} {
  return {
    id: "indian",
    label: "Indian cuisine",
    shortLabel: "Indian",
    description: diet === "vegan" ? INDIAN_VEGAN_DESC : INDIAN_DEFAULT_DESC,
    flag: "🍛",
  };
}

export const DIET_COPY: Record<DietaryPreference, { label: string; desc: string }> = {
  none: { label: "Non-veg", desc: "Chicken, mutton, fish, eggs, dairy and plants (no beef)." },
  vegetarian: { label: "Vegetarian", desc: "Plant-based foods, dairy, paneer & legumes. No meat, fish, or poultry." },
  vegan: { label: "Vegan", desc: "100% plant-powered. No meat, dairy, eggs, or animal products." },
  eggetarian: {
    label: "Eggetarian",
    desc: "Vegetarian diet with whole eggs & egg whites permitted. No meat or seafood.",
  },
  jain: {
    label: "Jain vegetarian",
    desc: "Lacto-vegetarian with complete exclusion of root vegetables (potatoes, onions, garlic).",
  },
};

/** A dietary preference's display name; unset reads as the default, Non-veg. */
export function getDietaryPreferenceLabel(pref: DietaryPreference | undefined): string {
  return DIET_COPY[pref ?? "none"].label;
}

/** A budget tier's name, short enough for a title line with its amount. */
export const TIER_LABELS = { budget: "Low cost", moderate: "Balanced", premium: "Flexible" } as const;

/**
 * The budget with its amount, not just its name: "Balanced · ~₹250 / day",
 * or "₹5,000 / mo" for an amount the user typed.
 */
export function getBudgetLabel(monthlyBudget: string | undefined): string {
  const value = monthlyBudget ?? "moderate";
  const tier = getLocalizedBudgetOptions().find((b) => b.id === value);
  if (tier) return `${TIER_LABELS[tier.id]} · ${tier.dailyRateFormatted}`;
  const amount = parseInt(value.replace(/[^0-9]/g, ""), 10);
  if (!Number.isFinite(amount) || amount <= 0) return value;
  const { currencySymbol } = getUserLocaleInfo();
  return `${formatMoneyWhole(currencySymbol, amount)} / mo`;
}
