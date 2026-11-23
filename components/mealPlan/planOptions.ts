import {
  CheckIcon,
  CircleDollarSignIcon,
  EggIcon,
  FishIcon,
  FlameIcon,
  GlobeIcon,
  LeafIcon,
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
} from "@/lib/mealPlan/regionalDatabases";
import { getLocalizedBudgetOptions } from "@/lib/units/localization";

/** Option lists for the meal-plan preferences flow (`app/app/(mealPlan)/generate.tsx`). */

const DIET_OPTIONS: Pick<SelectOption, "name" | "Icon">[] = [
  {
    name: "none",
    Icon: UtensilsIcon,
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

export function getDietaryOptions(): SelectOption[] {
  return DIET_OPTIONS.map((o) => ({
    ...o,
    label: t("dietPref." + o.name),
    description: t("dietPref." + o.name + "Desc"),
  }));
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

export function getAllergyOptions(): SelectOption[] {
  return ALLERGY_OPTIONS.map((o) => ({
    ...o,
    label: t("allergy." + o.name),
    description: t("allergy." + o.name + "Desc"),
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

/** Cuisine options; the first ("auto") is resolved from the user's country. */
export function getCulinaryOptions(country?: string): SelectOption[] {
  return CUISINES.map(({ id, Icon }) => {
    const meta = getCulinaryMeta(id, country);
    return { name: id, label: meta.label, description: meta.description, Icon };
  });
}

/** Budget tiers in the user's currency. */
export function getBudgetOptions(country?: string): SelectOption[] {
  const localizedBudgets = getLocalizedBudgetOptions(country);
  return localizedBudgets.map((b) => ({
    name: b.id,
    label: `${b.label} (${b.amountFormatted})`,
    description: `${b.dailyRateFormatted} • ${b.description}`,
    Icon:
      b.id === "budget"
        ? WalletIcon
        : b.id === "moderate"
          ? CircleDollarSignIcon
          : SparklesIcon,
  }));
}
