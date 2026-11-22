import Select, { SelectOption } from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import {
  SparklesIcon,
  DumbbellIcon,
  FlameIcon,
  TrophyIcon,
} from "lucide-react-native";
import OnboardingStep from "../../OnboardingStep";

const options: SelectOption[] = [
  {
    name: "beginner",
    label: "Beginner (0–1 year)",
    description: "New to lifting or building routine (< 1 year)",
    Icon: DumbbellIcon,
  },
  {
    name: "intermediate",
    label: "Intermediate (1–3 years)",
    description: "Consistent lifting, solid strength & muscle base",
    Icon: FlameIcon,
  },
  {
    name: "advanced",
    label: "Advanced (3+ years)",
    description: "Years of heavy lifting, high muscle mass",
    Icon: TrophyIcon,
  },
];

export default function OnboardingResistanceTraining() {
  const { data, setData } = useOnboardingContext();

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
    <OnboardingStep title="Resistance Training Experience">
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
