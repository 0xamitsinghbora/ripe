import { useEffect, useState } from "react";
import MakingSteps from "@/components/ui/MakingSteps";
import { useProfile } from "@/lib/db/hooks";
import { workoutMakingSteps } from "@/lib/workout/planSetup";

/** Each step ticks after this long; the last one waits for the plan itself. */
const STEP_MS = 900;

/** The plan being made, shown on the Train tab in its place. */
export default function WorkoutPlanMaking() {
  const steps = workoutMakingSteps(useProfile().data);
  const last = steps.length - 1;
  const [done, setDone] = useState(0);

  useEffect(() => {
    if (done >= last) return;
    const timer = setTimeout(() => {
      setDone((n) => n + 1);
    }, STEP_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [done, last]);

  return <MakingSteps title="Building your plan" steps={steps} done={done} />;
}
