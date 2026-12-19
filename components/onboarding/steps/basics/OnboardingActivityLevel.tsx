import Choice from "@/components/ui/Choice";
import ChoiceList from "../../ChoiceList";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { ACTIVITY_LEVELS } from "@/shared/domain";
import { ACTIVITY_COPY } from "../../activityOptions";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";
import OnboardingStep from "../../OnboardingStep";

export default function OnboardingActivityLevel() {
  const { data, setData } = useOnboardingContext();
  const advance = useAdvanceAfterPick();

  return (
    <OnboardingStep title="How much do you exercise?" description="Workouts or sports only. Walking comes next.">
      <ChoiceList>
        {ACTIVITY_LEVELS.map((level) => (
          <Choice
            key={level}
            title={ACTIVITY_COPY[level].label}
            subtitle={ACTIVITY_COPY[level].desc}
            selected={data.activityLevel === level}
            onPress={() => {
              setData((prev) => ({ ...prev, activityLevel: level }));
              advance();
            }}
          />
        ))}
      </ChoiceList>
    </OnboardingStep>
  );
}
