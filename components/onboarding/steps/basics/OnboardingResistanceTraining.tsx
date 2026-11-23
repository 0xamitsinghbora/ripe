import Select, { SelectOption } from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import {
  DumbbellIcon,
  FlameIcon,
  TrophyIcon,
} from "lucide-react-native";
import { useTranslation } from "@/lib/i18n";
import OnboardingStep from "../../OnboardingStep";

const options: SelectOption[] = [
  {
    name: "beginner",
    label: "beginner",
    description: "beginnerDesc",
    Icon: DumbbellIcon,
  },
  {
    name: "intermediate",
    label: "intermediate",
    description: "intermediateDesc",
    Icon: FlameIcon,
  },
  {
    name: "advanced",
    label: "advanced",
    description: "advancedDesc",
    Icon: TrophyIcon,
  },
];

export default function OnboardingResistanceTraining() {
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();

  const selectedOptions = data.resistanceTrainingExperience
    ? [
        data.resistanceTrainingExperience === "none"
          ? "beginner"
          : data.resistanceTrainingExperience,
      ]
    : [];

  const setSelectedOption = (name: string) => {
    if (
      name === "beginner" ||
      name === "intermediate" ||
      name === "advanced"
    ) {
      setData((prev) => ({ ...prev, resistanceTrainingExperience: name }));
    }
  };

  return (
    <OnboardingStep title={t("training.title")}>
      <Select
        options={options.map((o) => ({
          ...o,
          label: t(`training.${o.label}`),
          description: o.description && t(`training.${o.description}`),
        }))}
        selectedOptions={selectedOptions}
        onSelectOption={setSelectedOption}
        animated
        animationDelay={100}
      />
    </OnboardingStep>
  );
}
