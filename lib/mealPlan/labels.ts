import { t } from "@/lib/i18n/engine";
import { getDefaultCulinaryPreference } from "@/shared/culinary";
import type { CulinaryPreference, DietaryPreference } from "@/shared/plans";

/** Display labels for meal-plan preferences. The plan generator itself runs on the server. */

export type { CulinaryPreference, DietaryPreference };
export { getDefaultCulinaryPreference };

/**
 * Returns human-readable metadata for each culinary preference.
 */
export function getCulinaryMeta(
  culinary: CulinaryPreference,
  countryCode?: string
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
      const sub = getCulinaryMeta(defaultResolved, countryCode);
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
        description: t("cuisine.east_asianDesc"),
        flag: "🥢",
      };
    case "mediterranean":
      return {
        id: "mediterranean",
        label: t("cuisine.mediterranean"),
        shortLabel: t("cuisine.mediterraneanShort"),
        description: t("cuisine.mediterraneanDesc"),
        flag: "🫒",
      };
    case "latin_american":
      return {
        id: "latin_american",
        label: t("cuisine.latin_american"),
        shortLabel: t("cuisine.latin_americanShort"),
        description: t("cuisine.latin_americanDesc"),
        flag: "🥑",
      };
    case "middle_eastern":
      return {
        id: "middle_eastern",
        label: t("cuisine.middle_eastern"),
        shortLabel: t("cuisine.middle_easternShort"),
        description: t("cuisine.middle_easternDesc"),
        flag: "🧆",
      };
    case "indian":
      return {
        id: "indian",
        label: t("cuisine.indian"),
        shortLabel: t("cuisine.indianShort"),
        description: t("cuisine.indianDesc"),
        flag: "🍛",
      };
    case "global":
    default:
      return {
        id: "global",
        label: t("cuisine.global"),
        shortLabel: t("cuisine.globalShort"),
        description: t("cuisine.globalDesc"),
        flag: "🥗",
      };
  }
}

/**
 * Returns a friendly display name for a dietary preference key.
 */
export function getDietaryPreferenceLabel(pref?: string): string {
  const key =
    pref === "veg"
      ? "vegetarian"
      : pref && ["vegan", "vegetarian", "eggetarian", "jain", "pescatarian", "halal", "kosher"].includes(pref)
        ? pref
        : "none";
  return t(`dietPref.${key}`);
}
