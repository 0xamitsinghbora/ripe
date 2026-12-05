import { useAllMeals, useProfile } from "@/lib/db/hooks";
import useBodyweightLogs from "@/lib/workout/hooks/bodyweight/useBodyweightLogs";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  countReadings,
  getPlanUpdate,
  getTrendWeight,
  MIN_READINGS,
  needsWeighIn,
  type DayIntake,
} from "./checkIn";

/**
 * The plan update due, whether to ask for a weigh-in, today's weight in kg,
 * and how many weigh-ins are left before the remembered weight is replaced.
 */
export default function useCheckIn() {
  const profile = useProfile();
  const meals = useAllMeals();
  const logs = useBodyweightLogs("kg");

  // Read the clock on every visit, so an app left open still notices new weeks.
  const [visitedAt, setVisitedAt] = useState(() => Date.now());
  useFocusEffect(
    useCallback(() => {
      setVisitedAt(Date.now());
    }, []),
  );

  return useMemo(() => {
    const weighIns = logs.map((l) => ({ at: l.date.getTime(), kg: l.bodyweight }));
    // A weigh-in logged after arriving here is newer than the visit.
    const now = Math.max(visitedAt, ...weighIns.slice(-1).map((w) => Math.min(w.at, visitedAt + 86_400_000)));
    const days = new Map<number, number>();
    for (const meal of meals) {
      if (meal.status !== "done" || !meal.totalMacros) continue;
      const day = new Date(meal.createdAt).setHours(0, 0, 0, 0);
      days.set(day, (days.get(day) ?? 0) + meal.totalMacros.calories);
    }
    const intake: DayIntake[] = [...days].map(([day, kcal]) => ({ day, kcal }));
    const started = profile.data?.phaseStartedAt ?? 0;
    const sincePlan = weighIns.filter((w) => w.at >= started);
    return {
      calibrationLeft:
        profile.data && profile.data.weighedAt === undefined
          ? Math.max(0, MIN_READINGS - countReadings(sincePlan, now))
          : 0,
      planUpdate: getPlanUpdate({ profile, weighIns, intake, now }),
      askForWeight: needsWeighIn({ profile, weighIns, now }),
      trendWeight: getTrendWeight(
        weighIns.filter((w) => w.at >= started),
        now,
      ),
    };
  }, [profile, meals, logs, visitedAt]);
}
