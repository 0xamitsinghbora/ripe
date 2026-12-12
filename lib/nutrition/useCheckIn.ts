import { isWaterDay } from "@/lib/body/cycle";
import { useCycleLog } from "@/lib/body/cycleStore";
import { isProtected } from "@/lib/body/safety";
import { useAllMeals, useProfile } from "@/lib/db/hooks";
import { dayOf } from "@/lib/progress/streaks";
import useBodyweightLogs from "@/lib/workout/hooks/bodyweight/useBodyweightLogs";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import buildNutritionInputs, { isSameActivity } from "./buildNutritionInputs";
import { getAdaptationStepUpdate } from "./adaptation";
import {
  countReadings,
  getInsufficientCheckInSummary,
  getPlanUpdate,
  getTrendWeight,
  MIN_READINGS,
  needsWeighIn,
  type DayIntake,
} from "./checkIn";
import { computeEnergy } from "./computeNutritionTargets";

/**
 * The plan update due, whether to ask for a weigh-in, today's weight in kg,
 * how many weigh-ins are left before the remembered weight is replaced, and
 * the daily burn (measured from weigh-ins and logs once there are enough).
 * Recomputed on every visit, meal log and weigh-in.
 */
export default function useCheckIn() {
  const profile = useProfile();
  const meals = useAllMeals();
  const logs = useBodyweightLogs("kg");
  const cycle = useCycleLog();

  // Read the clock on every visit, so an app left open still notices new days.
  const [visitedAt, setVisitedAt] = useState(() => Date.now());
  useFocusEffect(
    useCallback(() => {
      setVisitedAt(Date.now());
    }, []),
  );

  return useMemo(() => {
    const weighIns = logs.map((l) => ({ at: l.date.getTime(), kg: l.bodyweight }));
    // Each meal log (added, changed or deleted) is a chance to recalibrate.
    const lastLogAt = meals.length > 0 ? Math.max(...meals.map((m) => m.updatedAt)) : undefined;
    // A weigh-in or meal logged after arriving here is newer than the visit.
    const now = Math.max(
      visitedAt,
      ...weighIns.slice(-1).map((w) => Math.min(w.at, visitedAt + 86_400_000)),
      ...(lastLogAt === undefined ? [] : [lastLogAt]),
    );
    const rollover = profile.data?.dayRolloverMinutes ?? 0;
    const days = new Map<number, number>();
    for (const meal of meals) {
      if (meal.status !== "done" || !meal.totalMacros) continue;
      const day = dayOf(meal.createdAt, rollover);
      days.set(day, (days.get(day) ?? 0) + meal.totalMacros.calories);
    }
    // A day marked incomplete counts even with nothing logged, so it's left out.
    const incomplete = new Set(profile.incompleteDays ?? []);
    for (const day of incomplete) if (!days.has(day)) days.set(day, 0);
    const intake: DayIntake[] = [...days].map(([day, kcal]) => ({
      day,
      kcal,
      ...(incomplete.has(day) ? { incomplete: true } : {}),
    }));
    const started = profile.data?.phaseStartedAt ?? 0;
    const sincePlan = weighIns.filter((w) => w.at >= started);
    const { data } = profile;
    const burn =
      data && !isProtected(data)
        ? {
            kcal: Math.round(computeEnergy(buildNutritionInputs(data)).maintenance),
            isMeasured: data.energyFactor !== undefined && isSameActivity(data.energyFactor, data),
          }
        : undefined;
    const waterDayFn =
      data?.sex === "female" && data.menopauseStage !== "menopause" && cycle.enabled && cycle.periods.length > 0
        ? (at: number) => isWaterDay(at, cycle.periods, data.menopauseStage)
        : undefined;
    const planUpdate = getPlanUpdate({
      profile,
      weighIns,
      intake,
      now,
      lastLogAt,
      // Water around a period isn't fat: those weigh-ins wait (ISS-031).
      ...(waterDayFn ? { isWaterDay: waterDayFn } : {}),
    });
    return {
      calibrationLeft:
        data && data.weighedAt === undefined
          ? Math.max(0, MIN_READINGS - countReadings(sincePlan, now, rollover))
          : 0,
      planUpdate,
      adaptationUpdate: planUpdate ? undefined : getAdaptationStepUpdate({ profile, meals, now }),
      insufficientCheckIn: getInsufficientCheckInSummary({
        profile,
        weighIns,
        intake,
        now,
        ...(waterDayFn ? { isWaterDay: waterDayFn } : {}),
      }),
      askForWeight: needsWeighIn({ profile, weighIns, now }),
      trendWeight: getTrendWeight(sincePlan, now, rollover),
      burn,
    };
  }, [profile, meals, logs, visitedAt, cycle]);
}
