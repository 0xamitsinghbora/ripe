import { useEffect, useState } from "react";
import MakingSteps from "@/components/ui/MakingSteps";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { activeLifestyleConditions } from "@/shared/domain";
import OnboardingPlan from "./OnboardingPlan";

/** About 1.7 s in all: long enough to read as work, short enough not to wait. */
const STAGE_MS = 340;
/** The step slides in first; ticking the list during the slide loses the first ticks. */
const START_AFTER_SLIDE_MS = 350;
const STAGES = 5;

export default function OnboardingCreatingPlan() {
  const { data, hasCreatedPlan, setHasCreatedPlan } = useOnboardingContext();
  const [done, setDone] = useState(0);

  useEffect(() => {
    if (hasCreatedPlan) return;
    if (done === STAGES) {
      setHasCreatedPlan(true);
      return;
    }
    const timer = setTimeout(
      () => {
        setDone((n) => n + 1);
      },
      done === 0 ? START_AFTER_SLIDE_MS + STAGE_MS : STAGE_MS,
    );
    return () => {
      clearTimeout(timer);
    };
  }, [done, hasCreatedPlan, setHasCreatedPlan]);

  if (hasCreatedPlan) return <OnboardingPlan />;

  const hasPcos = activeLifestyleConditions(data).includes("pcos");
  return (
    <MakingSteps
      title="Making your plan"
      done={done}
      steps={[
        "Worked out what your body uses",
        hasPcos ? "Set a safe pace for PCOS" : "Set a safe pace",
        "Picked your protein target",
        "Balanced your carbs and fat",
        "Matched your workouts to your week",
      ]}
    />
  );
}
