import { format } from "date-fns";
import { useMemo } from "react";
import { useWeighIns } from "@/lib/db/hooks";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import { weightInUnit } from "@/lib/units/conversions";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { gapFillAndBucketDaily } from "@/lib/workout/chart/rangeSeries";

/** Weigh-ins in the user's unit, by day (the day's last), week and month. */
export default function useBodyweightBuckets() {
  const weighIns = useWeighIns();
  const unit = useWeightUnit();
  const weekStartsOn = getFirstDayOfWeek();

  return useMemo(() => {
    if (weighIns.length === 0) return { daily: {}, weekly: {}, monthly: {} };
    const byDay = new Map<string, number>();
    for (const { at, kg } of weighIns) byDay.set(format(at, "yyyy-MM-dd"), weightInUnit(kg, unit));
    return gapFillAndBucketDaily(weighIns[0].at, (key) => byDay.get(key) ?? null, weekStartsOn);
  }, [weighIns, unit, weekStartsOn]);
}
