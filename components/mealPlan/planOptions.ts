import {
  CheckIcon,
  CircleDollarSignIcon,
  DrumstickIcon,
  EggIcon,
  FishIcon,
  FlameIcon,
  GlobeIcon,
  IndianRupeeIcon,
  LeafIcon,
  MapIcon,
  MapPinIcon,
  SaladIcon,
  ScaleIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SoupIcon,
  SparklesIcon,
  UtensilsIcon,
  WalletIcon,
  WheatIcon,
} from "lucide-react-native";
import type { SelectOption } from "@/components/ui/Select";
import { t } from "@/lib/i18n/engine";
import {
  type CulinaryPreference,
  getCulinaryMeta,
} from "@/lib/mealPlan/labels";
import { getLocalizedBudgetOptions, getUserLocaleInfo } from "@/lib/units/localization";
import { getDefaultCulinaryPreference } from "@/shared/culinary";
import { INDIAN_REGIONS, type IndianRegion } from "@/shared/domain";
import type { DietaryPreference } from "@/shared/plans";

/** Option lists for the meal-plan preferences flow (`app/app/(mealPlan)/generate.tsx`). */

const DIET_OPTIONS: Pick<SelectOption, "name" | "Icon">[] = [
  {
    name: "none",
    Icon: UtensilsIcon,
  },
  {
    name: "no_beef",
    Icon: DrumstickIcon,
  },
  {
    name: "vegetarian",
    Icon: SaladIcon,
  },
  {
    name: "vegan",
    Icon: LeafIcon,
  },
  {
    name: "eggetarian",
    Icon: EggIcon,
  },
  {
    name: "jain",
    Icon: SparklesIcon,
  },
  {
    name: "pescatarian",
    Icon: FishIcon,
  },
  {
    name: "halal",
    Icon: ShieldCheckIcon,
  },
  {
    name: "kosher",
    Icon: ScaleIcon,
  },
];

/**
 * Indian homes first, most common first: Jain and Eggetarian used to sit
 * below the fold under Pescatarian. No "no beef" option: in India non-veg
 * ("none", shown as "Non-veg") never includes beef.
 */
const INDIA_DIET_ORDER = ["vegetarian", "none", "eggetarian", "jain", "vegan", "pescatarian", "halal", "kosher"];

export function getDietaryOptions(country?: string): SelectOption[] {
  const isIndia = getUserLocaleInfo(country).isIndianRegion;
  const options = isIndia
    ? DIET_OPTIONS.filter((o) => INDIA_DIET_ORDER.includes(o.name)).sort(
        (a, b) => INDIA_DIET_ORDER.indexOf(a.name) - INDIA_DIET_ORDER.indexOf(b.name),
      )
    : DIET_OPTIONS;
  return options.map((o) => {
    const key = isIndia && o.name === "none" ? "noneIN" : o.name;
    return {
      ...o,
      Icon: isIndia && o.name === "none" ? DrumstickIcon : o.Icon,
      label: t("dietPref." + key),
      description: t("dietPref." + key + "Desc"),
    };
  });
}

/** A saved diet as the picker shows it: India's old "no beef" is its non-veg. */
export function dietForPicker(diet: DietaryPreference | undefined, country?: string): DietaryPreference | undefined {
  if (diet === "veg") return "vegetarian";
  return diet === "no_beef" && getUserLocaleInfo(country).isIndianRegion ? "none" : diet;
}

const ALLERGY_OPTIONS: Pick<SelectOption, "name" | "Icon">[] = [
  {
    name: "none",
    Icon: CheckIcon,
  },
  {
    name: "lactose",
    Icon: ShieldAlertIcon,
  },
  {
    name: "gluten",
    Icon: WheatIcon,
  },
  {
    name: "nuts",
    Icon: ShieldAlertIcon,
  },
  {
    name: "shellfish",
    Icon: ShieldAlertIcon,
  },
  {
    name: "eggs",
    Icon: ShieldAlertIcon,
  },
  {
    name: "soy",
    Icon: ShieldAlertIcon,
  },
];

/** Allergies a diet can't meet anyway: no point asking a vegetarian about prawns. */
function allergyApplies(name: string, diet?: DietaryPreference): boolean {
  if (!diet) return true;
  const noEggs = diet === "vegetarian" || diet === "veg" || diet === "vegan" || diet === "jain";
  const noSeafood = noEggs || diet === "eggetarian";
  if (name === "eggs") return !noEggs;
  if (name === "shellfish") return !noSeafood;
  return true;
}

/** In India the examples are Indian foods: curd, paneer, ghee and atta, not yogurt and "traditional flour". */
export function getAllergyOptions(diet?: DietaryPreference, country?: string): SelectOption[] {
  const isIndia = getUserLocaleInfo(country).isIndianRegion;
  return ALLERGY_OPTIONS.filter((o) => allergyApplies(o.name, diet)).map((o) => ({
    ...o,
    label: t("allergy." + o.name),
    description:
      isIndia && o.name !== "none" ? t("allergy." + o.name + "DescIN") : t("allergy." + o.name + "Desc"),
  }));
}

/** Cuisine options; the first ("auto") is resolved from the user's country. */
const CUISINES: { id: CulinaryPreference; Icon: SelectOption["Icon"] }[] = [
  { id: "auto", Icon: GlobeIcon },
  { id: "east_asian", Icon: SoupIcon },
  { id: "mediterranean", Icon: SaladIcon },
  { id: "latin_american", Icon: FlameIcon },
  { id: "middle_eastern", Icon: SparklesIcon },
  { id: "indian", Icon: UtensilsIcon },
  { id: "global", Icon: GlobeIcon },
];

/**
 * Cuisine options; the first ("auto") is resolved from the user's country.
 * The cuisine "auto" stands for is left out, so India doesn't list
 * "Auto-Detect (South Asian / Indian Cuisine)" and "South Asian / Indian
 * Cuisine" one under the other.
 */
export function getCulinaryOptions(country?: string, diet?: DietaryPreference): SelectOption[] {
  const autoResolvesTo = getDefaultCulinaryPreference(country);
  return CUISINES.filter(({ id }) => id === "auto" || id !== autoResolvesTo).map(({ id, Icon }) => {
    const meta = getCulinaryMeta(id, country, diet);
    return { name: id, label: meta.label, description: meta.description, Icon };
  });
}

/** Cuisines besides the country's own: in India, the ones under "Other cuisines". */
export function getOtherCuisineOptions(country?: string, diet?: DietaryPreference): SelectOption[] {
  return getCulinaryOptions(country, diet).filter((o) => o.name !== "auto");
}

/** A saved cuisine that is the country's own reads as "auto", the option shown for it. */
export function normalizeCulinaryChoice(culinary: CulinaryPreference, country?: string): CulinaryPreference {
  return culinary !== "auto" && culinary === getDefaultCulinaryPreference(country) ? "auto" : culinary;
}

/** Whether a cuisine choice ends up as Indian food (picked, or "auto" in India). */
export function isIndianCuisine(culinary: CulinaryPreference, country?: string): boolean {
  return culinary === "indian" || (culinary === "auto" && getDefaultCulinaryPreference(country) === "indian");
}

/** "all" stands for no region: food from all over India. */
export type RegionChoice = IndianRegion | "all";

/** Diets that never see fish, so a region's examples shouldn't be fish dishes. */
const NO_FISH: readonly DietaryPreference[] = ["vegetarian", "veg", "vegan", "jain", "eggetarian"];

/** Parts of India an Indian plan can lean towards, "all" first. */
export function getRegionOptions(diet?: DietaryPreference): SelectOption[] {
  const noFish = diet !== undefined && NO_FISH.includes(diet);
  return (["all", ...INDIAN_REGIONS] as const).map((name) => ({
    name,
    label: t(`indianRegion.${name}`),
    // Bengali food for a vegetarian is shukto and posto, not macher jhol.
    description: noFish && name === "east" ? t("indianRegion.eastDescVeg") : t(`indianRegion.${name}Desc`),
    Icon: name === "all" ? MapIcon : MapPinIcon,
  }));
}

/** Which set of example foods a diet sees on the budget step. */
function budgetExampleGroup(diet: DietaryPreference): "vegan" | "veg" | "jain" | "egg" | "fish" | "all" {
  if (diet === "vegan") return "vegan";
  if (diet === "jain") return "jain";
  if (diet === "vegetarian" || diet === "veg") return "veg";
  if (diet === "eggetarian") return "egg";
  if (diet === "pescatarian") return "fish";
  return "all";
}

/**
 * Budget tiers in the user's currency. In India the example foods follow the
 * diet, so a vegetarian isn't shown eggs and chicken.
 */
export function getBudgetOptions(country?: string, diet: DietaryPreference = "none"): SelectOption[] {
  const localizedBudgets = getLocalizedBudgetOptions(country);
  const isIndia = getUserLocaleInfo(country).isIndianRegion;
  const group = budgetExampleGroup(diet);
  return localizedBudgets.map((b) => ({
    name: b.id,
    label: `${b.label} (${b.amountFormatted})`,
    description: `${b.dailyRateFormatted} • ${isIndia ? t(`budgetExamples.${group}.${b.id}`) : b.description}`,
    Icon:
      b.id === "budget"
        ? WalletIcon
        : b.id === "moderate"
          ? isIndia
            ? IndianRupeeIcon
            : CircleDollarSignIcon
          : SparklesIcon,
  }));
}
