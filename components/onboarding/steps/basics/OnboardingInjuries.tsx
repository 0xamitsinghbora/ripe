import Select, { type SelectOption } from "@/components/ui/Select";
import { INJURY_COPY } from "@/components/workout/workoutOptions";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { WORKOUT_INJURIES, type WorkoutInjury } from "@/shared/domain";
import { ActivityIcon, CheckIcon, ShieldAlertIcon } from "lucide-react-native";
import OnboardingStep from "../../OnboardingStep";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";
import { toggleInOrder } from "@/lib/utils/toggleInOrder";

const NONE = "none";

/**
 * Optional orthopedic joint/injury screening during onboarding.
 * Unlike medical safety gates, injuries never block calorie/goal planning —
 * they only hard-exclude contraindicated movements in the workout engine.
 */
export default function OnboardingInjuries() {
  const { data, setData } = useOnboardingContext();
  const advance = useAdvanceAfterPick();

  const options: (SelectOption & { name: WorkoutInjury | typeof NONE })[] = [
    { name: NONE, label: "No joint pain or injuries", Icon: CheckIcon },
    ...WORKOUT_INJURIES.map((inj) => ({
      name: inj,
      label: INJURY_COPY[inj].label,
      description: INJURY_COPY[inj].desc,
      Icon: inj === "knee_pain" || inj === "lower_back_injury" ? ShieldAlertIcon : ActivityIcon,
    })),
  ];

  const selected = data.injuries === undefined ? [] : data.injuries.length === 0 ? [NONE] : data.injuries;

  const select = (name: string) => {
    if (name === NONE) {
      setData((prev) => ({ ...prev, injuries: [] }));
      advance();
      return;
    }
    const injury = WORKOUT_INJURIES.find((c) => c === name);
    if (!injury) return;
    setData((prev) => {
      const injuries = toggleInOrder(WORKOUT_INJURIES, prev.injuries, injury);
      return { ...prev, injuries: injuries.length === 0 ? undefined : injuries };
    });
  };

  return (
    <OnboardingStep
      eyebrow="Safety"
      eyebrowTone="workout"
      title="Any joint pain or injuries?"
      highlight="injuries"
      highlightTone="workout"
      description="We'll leave out exercises that stress sore joints and pick safer alternatives."
      inputLow
    >
      <Select
        options={options}
        selectedOptions={selected}
        onSelectOption={select}
        multiple
        animated
        animationDelay={100}
      />
    </OnboardingStep>
  );
}
