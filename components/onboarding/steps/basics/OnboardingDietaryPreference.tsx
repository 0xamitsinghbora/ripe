import Select, { SelectOption } from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import {
  EggIcon,
  FishIcon,
  LeafIcon,
  SaladIcon,
  ScaleIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UtensilsIcon,
} from "lucide-react-native";
import OnboardingStep from "../../OnboardingStep";
import type { DietaryPreference } from "@/lib/mealPlan/regionalDatabases";

const options: SelectOption[] = [
  {
    name: "none",
    label: "No Preference",
    description: "Balanced omnivore diet with poultry, fish, eggs, dairy & plants.",
    Icon: UtensilsIcon,
  },
  {
    name: "vegetarian",
    label: "Vegetarian",
    description: "Plant-based foods, dairy, paneer & legumes. No meat, fish, or poultry.",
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

export default function OnboardingDietaryPreference() {
  const { data, setData } = useOnboardingContext();

  const currentPref =
    data.dietaryPreference === "veg"
      ? "vegetarian"
      : data.dietaryPreference ?? "none";

  const selectedOptions = [currentPref];

  const setSelectedOption = (name: string) => {
    setData((prev) => ({
      ...prev,
      dietaryPreference: name as DietaryPreference,
    }));
  };

  return (
    <OnboardingStep
      title="Any dietary or religious preferences?"
      description="We'll tailor your meal plan ingredients, recipes, and cultural staples to your exact dietary lifestyle."
    >
      <Select
        options={options}
        selectedOptions={selectedOptions}
        onSelectOption={setSelectedOption}
        animated
        animationDelay={100}
      />
    </OnboardingStep>
  );
}
