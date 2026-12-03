import Select, { SelectOption } from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import {
  DumbbellIcon,
  FlameIcon,
  SparklesIcon,
  TrophyIcon,
} from "lucide-react-native";
import { useTranslation } from "@/lib/i18n";
import OnboardingStep from "../../OnboardingStep";

const options: (SelectOption & { labelKey: string })[] = [
  {
    name: "none",
    label: "never",
    labelKey: "twinBody.training.never",
    Icon: SparklesIcon,
  },
  {
    name: "beginner",
    label: "beginner",
    labelKey: "twinBody.training.beginner",
    Icon: DumbbellIcon,
  },
  {
    name: "intermediate",
    label: "intermediate",
    labelKey: "twinBody.training.intermediate",
    Icon: FlameIcon,
  },
  {
    name: "advanced",
    label: "advanced",
    labelKey: "twinBody.training.advanced",
    Icon: TrophyIcon,
  },
];

export default function OnboardingResistanceTraining() {
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();

  const selectedOptions = data.resistanceTrainingExperience
    ? [data.resistanceTrainingExperience]
    : [];

  const setSelectedOption = (name: string) => {
    if (
      name === "none" ||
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
          name: o.name,
          Icon: o.Icon,
          label: t(o.labelKey),
        }))}
        selectedOptions={selectedOptions}
        onSelectOption={setSelectedOption}
        animated
        animationDelay={100}
      />
    </OnboardingStep>
  );
}
