import {
  CheckIcon,
  CoinsIcon,
  DrumstickIcon,
  EggIcon,
  IndianRupeeIcon,
  LeafIcon,
  MapIcon,
  MapPinIcon,
  SaladIcon,
  ShieldAlertIcon,
  SproutIcon,
  WalletIcon,
  WheatIcon,
  type LucideIcon,
} from "lucide-react-native";
import type { SelectOption } from "@/components/ui/Select";
import { DIET_COPY } from "@/lib/mealPlan/labels";
import { getLocalizedBudgetOptions } from "@/lib/units/localization";
import {
  INDIAN_REGIONS,
  type IndianRegion,
  type KitchenAppliance,
  type MealCook,
} from "@/shared/domain";
import type { DietaryPreference } from "@/shared/plans";

export const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export const APPLIANCE_LABELS: Record<KitchenAppliance, string> = {
  gas_stove: "Gas stove",
  induction: "Induction",
  pressure_cooker: "Pressure cooker",
  mixer_grinder: "Mixer grinder",
  fridge: "Fridge",
  microwave: "Microwave",
  oven: "Oven / OTG",
  air_fryer: "Air fryer",
  rice_cooker: "Rice cooker",
  sandwich_maker: "Sandwich maker / toaster",
  kettle: "Electric kettle",
};

export const MEAL_COOK_LABELS: Record<MealCook, string> = {
  self: "Me",
  family: "Family",
  cook: "Cook",
  mess: "Mess / canteen",
  tiffin: "Tiffin service",
};

export { MEAL_TYPE_LABELS } from "@/lib/meal/mealTypes";

/** Option lists for the meal-plan preferences flow (`app/app/(mealPlan)/generate.tsx`). */

/** Shown in this order: the common choices first. */
const DIET_ORDER: readonly DietaryPreference[] = ["vegetarian", "none", "eggetarian", "jain", "vegan"];

const DIET_ICONS: Record<DietaryPreference, LucideIcon> = {
  vegetarian: SaladIcon,
  none: DrumstickIcon,
  eggetarian: EggIcon,
  jain: SproutIcon,
  vegan: LeafIcon,
};

export function getDietaryOptions(): SelectOption[] {
  return DIET_ORDER.map((name) => ({
    name,
    Icon: DIET_ICONS[name],
    label: DIET_COPY[name].label,
    description: DIET_COPY[name].desc,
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

/** Allergies a diet can't meet anyway: no point asking a vegetarian about prawns. */
function allergyApplies(name: string, diet?: DietaryPreference): boolean {
  if (!diet) return true;
  const noEggs = diet === "vegetarian" || diet === "vegan" || diet === "jain";
  const noSeafood = noEggs || diet === "eggetarian";
  if (name === "eggs") return !noEggs;
  if (name === "shellfish") return !noSeafood;
  return true;
}

const ALLERGY_COPY: Record<string, { label: string; desc: string }> = {
  none: {
    label: "No allergies",
    desc: "No known food allergies or intolerances.",
  },
  lactose: {
    label: "Lactose / dairy",
    desc: "No milk, curd, paneer, ghee, butter, chaas or khoya.",
  },
  gluten: {
    label: "Gluten / wheat",
    desc: "No atta, maida, suji, roti, paratha or barley.",
  },
  nuts: {
    label: "Peanuts & tree nuts",
    desc: "No peanuts, badam, kaju, akhrot or chikki.",
  },
  shellfish: {
    label: "Shellfish & seafood",
    desc: "No prawns, crab, fish or other seafood.",
  },
  eggs: {
    label: "Eggs",
    desc: "No eggs, egg bhurji, omelette or egg in baking.",
  },
  soy: {
    label: "Soy & soybeans",
    desc: "No soya chunks, tofu, soy milk or soy nuts.",
  },
};

export function getAllergyOptions(diet?: DietaryPreference): SelectOption[] {
  return ALLERGY_OPTIONS.filter((o) => allergyApplies(o.name, diet)).map((o) => {
    const copy = ALLERGY_COPY[o.name];
    return {
      ...o,
      label: copy.label,
      description: copy.desc,
    };
  });
}

/** "all" stands for no region: food from all over India. */
export type RegionChoice = IndianRegion | "all";

/** Diets that never see fish, so a region's examples shouldn't be fish dishes. */
const NO_FISH: readonly DietaryPreference[] = ["vegetarian", "vegan", "jain", "eggetarian"];

const INDIAN_REGION_COPY: Record<RegionChoice, { label: string; desc: string }> = {
  all: { label: "All of India", desc: "A mix of dishes from every region." },
  north: { label: "North Indian", desc: "Roti, dal, rajma, chole, paneer, sabzi." },
  south: { label: "South Indian", desc: "Rice, idli, dosa, sambar, upma, poriyal, curd rice." },
  west: { label: "Gujarati & Maharashtrian", desc: "Dhokla, thepla, poha, usal, bhakri." },
  east: { label: "Bengali & Odia", desc: "Rice, macher jhol, cholar dal, mustard oil." },
};

/** Parts of India an Indian plan can lean towards, "all" first. */
export function getRegionOptions(diet?: DietaryPreference): SelectOption[] {
  const noFish = diet !== undefined && NO_FISH.includes(diet);
  return (["all", ...INDIAN_REGIONS] as const).map((name) => ({
    name,
    label: INDIAN_REGION_COPY[name].label,
    // Bengali food for a vegetarian is shukto and posto, not macher jhol.
    description: noFish && name === "east" ? "Rice, cholar dal, shukto, posto, mustard oil." : INDIAN_REGION_COPY[name].desc,
    Icon: name === "all" ? MapIcon : MapPinIcon,
  }));
}

/** Which set of example foods a diet sees on the budget step. */
function budgetExampleGroup(diet: DietaryPreference): "vegan" | "veg" | "jain" | "egg" | "all" {
  if (diet === "vegan") return "vegan";
  if (diet === "jain") return "jain";
  if (diet === "vegetarian") return "veg";
  if (diet === "eggetarian") return "egg";
  return "all";
}

const BUDGET_EXAMPLES: Record<
  "vegan" | "veg" | "jain" | "egg" | "all",
  Record<"budget" | "moderate" | "premium", string>
> = {
  all: {
    budget: "Dal, rice, roti, eggs, soya chunks and seasonal sabzi.",
    moderate: "Adds chicken, paneer, curd, rajma, chana and fruit.",
    premium: "Adds fish, ghee, almonds, walnuts and more paneer and chicken.",
  },
  egg: {
    budget: "Dal, rice, roti, eggs, soya chunks and seasonal sabzi.",
    moderate: "Adds paneer, curd, rajma, chana, sprouts and fruit.",
    premium: "Adds tofu, ghee, almonds, walnuts and more paneer.",
  },
  veg: {
    budget: "Dal, rice, roti, soya chunks, curd and seasonal sabzi.",
    moderate: "Adds paneer, rajma, chana, sprouts and fruit.",
    premium: "Adds tofu, ghee, almonds, walnuts and more paneer.",
  },
  jain: {
    budget: "Moong dal, rice, roti, curd and above-ground sabzi.",
    moderate: "Adds paneer, chana, moong chilla and fruit.",
    premium: "Adds tofu, ghee, almonds, walnuts and more paneer.",
  },
  vegan: {
    budget: "Dal, rice, roti, soya chunks, chana and seasonal sabzi.",
    moderate: "Adds rajma, sprouts, roasted soy nuts and fruit.",
    premium: "Adds tofu, almonds, walnuts and seeds.",
  },
};

/**
 * Budget tiers in INR, with diet-appropriate example foods.
 */
export function getBudgetOptions(diet: DietaryPreference = "none"): SelectOption[] {
  const localizedBudgets = getLocalizedBudgetOptions();
  const group = budgetExampleGroup(diet);
  return localizedBudgets.map((b) => ({
    name: b.id,
    label: `${b.label} (${b.amountFormatted})`,
    description: `${b.dailyRateFormatted} • ${BUDGET_EXAMPLES[group][b.id]}`,
    Icon:
      b.id === "budget"
        ? WalletIcon
        : b.id === "moderate"
          ? IndianRupeeIcon
          : CoinsIcon,
  }));
}
