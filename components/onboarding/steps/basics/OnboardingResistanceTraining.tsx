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
    Icon: DumbbellIcon,
  },
  {
    name: "intermediate",
    label: "intermediate",
    Icon: FlameIcon,
  },
  {
    name: "advanced",
    label: "advanced",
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
          label: t(`twinBody.training.${o.label}`),
        }))}
        selectedOptions={selectedOptions}
        onSelectOption={setSelectedOption}
        animated
        animationDelay={100}
      />
    </OnboardingStep>
  );
}
