import Button from "@/components/ui/Button";
import InjuryPicker from "@/components/workout/setup/InjuryPicker";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { useAdvance } from "../../OnboardingAdvance";
import OnboardingStep from "../../OnboardingStep";

/**
 * Joints that hurt. Unlike the health check, these never change the calories
 * or the goal: they only keep exercises that stress them out of the workouts.
 */
export default function OnboardingInjuries() {
  const { data, setData } = useOnboardingContext();
  return (
    <OnboardingStep
      title="Any joint pain or injuries?"
      description="We'll leave out exercises that stress them and use safer ones."
    >
      <InjuryPicker
        value={data.injuries ?? []}
        onChange={(injuries) => {
          setData((prev) => ({ ...prev, injuries: injuries.length === 0 ? undefined : injuries }));
        }}
      />
    </OnboardingStep>
  );
}

/** Answers "none" and moves on. Sits above Continue. */
export function NoInjuriesButton() {
  const { setData } = useOnboardingContext();
  const advance = useAdvance();
  return (
    <Button
      variant="secondary"
      size="lg"
      onPress={() => {
        setData((prev) => ({ ...prev, injuries: [] }));
        advance();
      }}
    >
      No joint pain or injuries
    </Button>
  );
}
