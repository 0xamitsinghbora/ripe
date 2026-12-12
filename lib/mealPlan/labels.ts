import { t } from "@/lib/i18n/engine";
import type { TranslationKey } from "@/lib/i18n/types";
import en from "@/lib/i18n/translations/en.json";
import { getDefaultCulinaryPreference } from "@/shared/culinary";
import type { CulinaryPreference, DietaryPreference } from "@/shared/plans";
import { getLocalizedBudgetOptions, getUserLocaleInfo } from "@/lib/units/localization";

/** Display labels for meal-plan preferences. The plan generator itself runs on the server. */

export type { CulinaryPreference, DietaryPreference };
export { getDefaultCulinaryPreference };

/** Which of a cuisine's example lists a diet sees (`cuisine.byDiet`); undefined: the usual one. */
function cuisineDietGroup(diet: DietaryPreference | undefined): keyof typeof en.cuisine.byDiet | undefined {
  switch (diet) {
    case "no_beef":
      return "noBeef";
    case "pescatarian":
      return "fish";
    case "vegetarian":
    case "veg":
    case "eggetarian":
      return "veg";
    case "vegan":
      return "vegan";
    case "jain":
      return "jain";
    default:
      return undefined;
  }
}

/**
 * A cuisine's example foods, for the diet when given: a Jain user isn't shown
 * salmon and flank steak.
 */
function cuisineDescription(culinary: Exclude<CulinaryPreference, "auto">, diet?: DietaryPreference): string {
  const group = cuisineDietGroup(diet);
  const list: Partial<Record<string, string>> | undefined = group ? en.cuisine.byDiet[group] : undefined;
  return group && list?.[culinary]
    ? t(`cuisine.byDiet.${group}.${culinary}` as TranslationKey)
    : t(`cuisine.${culinary}Desc` as TranslationKey);
}

/**
 * Returns human-readable metadata for each culinary preference. With a diet,
 * the description's example foods are ones that diet eats.
 */
export function getCulinaryMeta(
  culinary: CulinaryPreference,
  countryCode?: string,
  diet?: DietaryPreference
): {
  id: CulinaryPreference;
  label: string;
  shortLabel: string;
  description: string;
  flag: string;
} {
  switch (culinary) {
    case "auto": {
      const defaultResolved = getDefaultCulinaryPreference(countryCode);
      const sub = getCulinaryMeta(defaultResolved, countryCode, diet);
      return {
        id: "auto",
        label: t("cuisine.auto", { name: sub.label }),
        shortLabel: sub.shortLabel,
        description: t("cuisine.autoDesc", { name: sub.label }),
        flag: "🌐",
      };
    }
    case "east_asian":
      return {
        id: "east_asian",
        label: t("cuisine.east_asian"),
        shortLabel: t("cuisine.east_asianShort"),
        description: cuisineDescription("east_asian", diet),
        flag: "🥢",
      };
    case "mediterranean":
      return {
        id: "mediterranean",
        label: t("cuisine.mediterranean"),
        shortLabel: t("cuisine.mediterraneanShort"),
        description: cuisineDescription("mediterranean", diet),
        flag: "🫒",
      };
    case "latin_american":
      return {
        id: "latin_american",
        label: t("cuisine.latin_american"),
        shortLabel: t("cuisine.latin_americanShort"),
        description: cuisineDescription("latin_american", diet),
        flag: "🥑",
      };
    case "middle_eastern":
      return {
        id: "middle_eastern",
        label: t("cuisine.middle_eastern"),
        shortLabel: t("cuisine.middle_easternShort"),
        description: cuisineDescription("middle_eastern", diet),
        flag: "🧆",
      };
    case "indian":
      return {
        id: "indian",
        label: t("cuisine.indian"),
        shortLabel: t("cuisine.indianShort"),
        description: cuisineDescription("indian", diet),
        flag: "🍛",
      };
    case "global":
    default:
      return {
        id: "global",
        label: t("cuisine.global"),
        shortLabel: t("cuisine.globalShort"),
        description: cuisineDescription("global", diet),
        flag: "🥗",
      };
  }
}

/**
 * Returns a friendly display name for a dietary preference key.
 */
export function getDietaryPreferenceLabel(pref?: string, country?: string): string {
  // In India non-veg never includes beef, so both read as "Non-veg".
  if ((!pref || pref === "none" || pref === "no_beef") && getUserLocaleInfo(country).isIndianRegion) {
    return t("dietPref.noneIN");
  }
  const key =
    pref === "veg"
      ? "vegetarian"
      : pref && ["vegan", "vegetarian", "eggetarian", "no_beef", "jain", "pescatarian", "halal", "kosher"].includes(pref)
        ? pref
        : "none";
  return t(`dietPref.${key}`);
}

/**
 * The budget with its amount, not just its name: "Moderate · ~₹250 / day",
 * or "₹5,000 / mo" for an amount the user typed.
 */
export function getBudgetLabel(monthlyBudget: string | undefined, countryCode?: string): string {
  const value = monthlyBudget ?? "moderate";
  const tier = getLocalizedBudgetOptions(countryCode).find((b) => b.id === value);
  if (tier) return `${t(`dietPlan.tier.${tier.id}`)} · ${tier.dailyRateFormatted}`;
  const amount = parseInt(value.replace(/[^0-9]/g, ""), 10);
  if (!Number.isFinite(amount) || amount <= 0) return value;
  const { currencySymbol, isIndianRegion } = getUserLocaleInfo(countryCode);
  const formatted = amount.toLocaleString(isIndianRegion ? "en-IN" : "en-US");
  return t("dietPlan.budgetPerMonth", { amount: `${currencySymbol}${formatted}` });
}
