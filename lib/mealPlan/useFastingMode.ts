import { useState } from "react";
import { useProfile } from "@/lib/db/hooks";
import { saveActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { haptic } from "@/lib/ui/haptics";
import logError from "@/lib/utils/logError";
import type { DietPlan } from "@/shared/plans";
import { generateFastingDay } from "./generateMealPlan";
import { isFastingDate, withFastingDate, withNavratriMode } from "./planDay";

type FastKind = "fasting" | "navratri";

/** Turns a fast today, or nine days of Navratri, on and off. The first one needs its meals made. */
export default function useFastingMode(plan: DietPlan) {
  const { data } = useProfile();
  const [isMaking, setIsMaking] = useState(false);
  const [failed, setFailed] = useState<FastKind | null>(null);

  const set = async (kind: FastKind, on: boolean) => {
    const apply = kind === "fasting" ? withFastingDate : withNavratriMode;
    const today = new Date();
    setFailed(null);
    if (!on || plan.fastingDay) {
      saveActiveMealPlan(apply(plan, today, on));
      haptic.selection();
      return;
    }
    setIsMaking(true);
    try {
      const fastingDay = await generateFastingDay(plan, data);
      saveActiveMealPlan(apply({ ...plan, fastingDay }, today, true));
      haptic.success();
    } catch (error) {
      logError(`${kind} generation failed`, error);
      setFailed(kind);
    } finally {
      setIsMaking(false);
    }
  };

  return {
    isFasting: isFastingDate(plan, new Date()),
    isNavratri: plan.navratriActive === true,
    isMaking,
    failed,
    set,
    retry: () => {
      if (failed) void set(failed, true);
    },
    dismiss: () => {
      setFailed(null);
    },
  };
}
