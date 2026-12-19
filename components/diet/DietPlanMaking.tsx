import { useEffect, useState } from "react";
import MakingSteps from "@/components/ui/MakingSteps";
import { useProfile } from "@/lib/db/hooks";
import { makingSteps } from "@/lib/mealPlan/foodTab";
import { dietIncludesMeat } from "@/lib/mealPlan/generateMealPlan";

/** Each step ticks after this long; the last one waits for the plan itself. */
const STEP_MS = 1500;

/** FD-06: a meal plan being made. It carries on when the user leaves, and a notification says it's ready. */
export default function DietPlanMaking() {
  const { data, targets } = useProfile();
  const [done, setDone] = useState(0);
  const meatDays = dietIncludesMeat(data?.dietaryPreference) ? data?.meatDays?.length : undefined;
  const steps = makingSteps({ calories: targets.calories, mealsPerDay: data?.mealsPerDay, meatDays });
  const last = steps.length - 1;

  useEffect(() => {
    if (done >= last) return;
    const timer = setTimeout(() => {
      setDone((n) => n + 1);
    }, STEP_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [done, last]);

  return <MakingSteps title="Making your week" steps={steps} done={done} note="You can leave this screen. We'll tell you when it's ready." />;
}
