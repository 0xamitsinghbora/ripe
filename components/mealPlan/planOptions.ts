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
import { getCulinaryMeta } from "@/lib/mealPlan/regionalDatabases";
import { getLocalizedBudgetOptions } from "@/lib/units/localization";

/** Option lists for the meal-plan preferences flow (`app/app/(mealPlan)/generate.tsx`). */

export const dietaryOptions: SelectOption[] = [
  {
    name: "none",
    label: "No Preference",
    description: "Balanced omnivore diet with poultry, meat, fish, eggs, dairy & plants.",
    Icon: UtensilsIcon,
  },
  {
    name: "vegetarian",
    label: "Vegetarian",
    description: "Plant-based foods, dairy, paneer, legumes & grains. No meat or fish.",
    Icon: SaladIcon,
  },
  {
    name: "vegan",
    label: "Vegan",
    description: "100% plant-powered. No meat, dairy, eggs, or animal products.",
    Icon: LeafIcon,
  },
  {
    name: "eggetarian",
    label: "Eggetarian",
    description: "Vegetarian diet with whole eggs & egg whites permitted. No meat or seafood.",
    Icon: EggIcon,
  },
  {
    name: "jain",
    label: "Jain Vegetarian",
    description: "Lacto-vegetarian with complete exclusion of root vegetables (potatoes, onions, garlic).",
    Icon: SparklesIcon,
  },
  {
    name: "pescatarian",
    label: "Pescatarian",
    description: "Plant-based and vegetarian foods plus fish and seafood. No poultry or red meat.",
    Icon: FishIcon,
  },
  {
    name: "halal",
    label: "Halal",
    description: "Halal guidelines with strict exclusion of pork, lard, gelatin, and alcohol.",
    Icon: ShieldCheckIcon,
  },
  {
    name: "kosher",
    label: "Kosher",
    description: "Kosher rules with strict separation of meat and dairy, and kosher seafood.",
    Icon: ScaleIcon,
  },
];

export const allergyOptions: SelectOption[] = [
  {
    name: "none",
    label: "No Allergies",
    description: "No known food allergies or intolerances.",
    Icon: CheckIcon,
  },
  {
    name: "lactose",
    label: "Lactose / Dairy",
    description: "No milk, cheese, yogurt, whey, butter, or paneer.",
    Icon: ShieldAlertIcon,
  },
  {
    name: "gluten",
    label: "Gluten / Wheat",
    description: "No wheat, barley, rye, or traditional flour products.",
    Icon: WheatIcon,
  },
  {
    name: "nuts",
    label: "Peanuts & Tree Nuts",
    description: "No peanuts, almonds, walnuts, cashews, or nut butters.",
    Icon: ShieldAlertIcon,
  },
  {
    name: "shellfish",
    label: "Shellfish & Seafood",
    description: "No shrimp, crab, lobster, fish, or mollusks.",
    Icon: ShieldAlertIcon,
  },
  {
    name: "eggs",
    label: "Eggs",
    description: "No whole eggs, egg whites, or egg-based ingredients.",
    Icon: ShieldAlertIcon,
  },
  {
    name: "soy",
    label: "Soy & Soybeans",
    description: "No tofu, edamame, soy milk, or soy sauce.",
    Icon: ShieldAlertIcon,
  },
];

/** Cuisine options; the first ("auto") is resolved from the user's country. */
export function getCulinaryOptions(country?: string): SelectOption[] {
  const autoDetectedCulinaryMeta = getCulinaryMeta("auto", country);
  return [
    {
      name: "auto",
      label: autoDetectedCulinaryMeta.label,
      description: autoDetectedCulinaryMeta.description,
      Icon: GlobeIcon,
    },
    {
      name: "east_asian",
      label: "East Asian Cuisine",
      description:
        "Steamed rice, soba noodles, tofu, edamame, salmon, mackerel, miso soup, bok choy & nori.",
      Icon: SoupIcon,
    },
    {
      name: "mediterranean",
      label: "Mediterranean Cuisine",
      description:
        "Extra virgin olive oil, lentils, chickpeas, Greek yogurt, feta, sardines, wild tuna & sourdough.",
      Icon: SaladIcon,
    },
    {
      name: "latin_american",
      label: "Latin American Cuisine",
      description:
        "Black beans, pinto beans, corn tortillas, plantains, flank steak, avocado & queso fresco.",
      Icon: FlameIcon,
    },
    {
      name: "middle_eastern",
      label: "Middle Eastern Cuisine",
      description:
        "Hummus, tahini, shorbat adas lentil soup, mujaddara, labneh, chicken shish tawook & halloumi.",
      Icon: SparklesIcon,
    },
    {
      name: "indian",
      label: "South Asian / Indian Cuisine",
      description:
        "Whole wheat roti, dals, chole, rajma, paneer, curd, khichdi, poha & wholesome desi staples.",
      Icon: UtensilsIcon,
    },
    {
      name: "global",
      label: "Global / Western Cuisine",
      description:
        "Rolled oats, quinoa, grilled chicken breast, Atlantic salmon, sweet potato, Greek yogurt & greens.",
      Icon: GlobeIcon,
    },
  ];
}

/** Budget tiers in the user's currency. */
export function getBudgetOptions(country?: string): SelectOption[] {
  const localizedBudgets = getLocalizedBudgetOptions(country);
  return localizedBudgets.map((b) => ({
    name: b.id,
    label: `${b.label} (${b.amountFormatted})`,
    description: `${b.dailyRateFormatted} • ${b.description}`,
    Icon: b.id === "budget" ? WalletIcon : b.id === "moderate" ? CircleDollarSignIcon : SparklesIcon,
  }));
}
