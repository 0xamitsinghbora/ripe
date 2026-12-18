import Select, { type SelectOption } from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { ACTIVITY_LEVELS, type ActivityLevel } from "@/shared/domain";
import { ArmchairIcon, BikeIcon, FootprintsIcon, KayakIcon, type LucideIcon } from "lucide-react-native";
import { ACTIVITY_COPY } from "../../activityOptions";
import OnboardingStep from "../../OnboardingStep";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";

const ICONS: Record<ActivityLevel, LucideIcon> = {
  sedentary: ArmchairIcon,
  lightly_active: FootprintsIcon,
  moderately_active: BikeIcon,
  very_active: KayakIcon,
};

export default function OnboardingActivityLevel() {
  const { data, setData } = useOnboardingContext();
  const advance = useAdvanceAfterPick();

  const options: SelectOption[] = ACTIVITY_LEVELS.map((level) => ({
    name: level,
    label: ACTIVITY_COPY[level].label,
    description: ACTIVITY_COPY[level].desc,
    Icon: ICONS[level],
  }));

  const selectedOptions = data.activityLevel ? [data.activityLevel] : [];
  const setSelectedOption = (name: string) => {
    const activityLevel = ACTIVITY_LEVELS.find((level) => level === name);
    if (!activityLevel) return;
    setData((prev) => ({ ...prev, activityLevel }));
    advance();
  };

  return (
    <OnboardingStep
      eyebrow="Training"
      eyebrowTone="workout"
      title="How much do you exercise?"
      highlight="exercise"
      highlightTone="workout"
      description="Workouts or sports only. Walking and work come next."
      inputLow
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
