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
import { useTranslation } from "@/lib/i18n";
import OnboardingStep from "../../OnboardingStep";
import MeatDaysPicker from "@/components/mealPlan/MeatDaysPicker";
import { dietIncludesMeat } from "@/lib/mealPlan/generateMealPlan";
import type { DietaryPreference } from "@/lib/mealPlan/labels";

const options: SelectOption[] = [
  {
    name: "none",
    label: "none",
    description: "noneDesc",
    Icon: UtensilsIcon,
  },
  {
    name: "vegetarian",
    label: "vegetarian",
    description: "vegetarianDesc",
    Icon: SaladIcon,
  },
  {
    name: "vegan",
    label: "vegan",
    description: "veganDesc",
    Icon: LeafIcon,
  },
  {
    name: "eggetarian",
    label: "eggetarian",
    description: "eggetarianDesc",
    Icon: EggIcon,
  },
  {
    name: "jain",
    label: "jain",
    description: "jainDesc",
    Icon: SparklesIcon,
  },
  {
    name: "pescatarian",
    label: "pescatarian",
    description: "pescatarianDesc",
    Icon: FishIcon,
  },
  {
    name: "halal",
    label: "halal",
    description: "halalDesc",
    Icon: ShieldCheckIcon,
  },
  {
    name: "kosher",
    label: "kosher",
    description: "kosherDesc",
    Icon: ScaleIcon,
  },
];

export default function OnboardingDietaryPreference() {
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();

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
      title={t("dietPref.title")}
      description={t("dietPref.description")}
    >
      <Select
        options={options.map((o) => ({
          ...o,
          label: t(`dietPref.${o.label}`),
          description: o.description && t(`dietPref.${o.description}`),
        }))}
        selectedOptions={selectedOptions}
        onSelectOption={setSelectedOption}
        animated
        animationDelay={100}
      />
      {dietIncludesMeat(data.dietaryPreference) ? (
        <MeatDaysPicker
          value={data.meatDays}
          onChange={(meatDays) => {
            setData((prev) => ({ ...prev, meatDays }));
          }}
        />
      ) : null}
    </OnboardingStep>
  );
}
