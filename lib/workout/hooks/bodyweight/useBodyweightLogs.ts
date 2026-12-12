import { useWorkoutContext } from "@/context/WorkoutContext";
import kgToLbs from "@/lib/units/kgToLbs";
import lbsToKg from "@/lib/units/lbsToKg";
import useWeightUnit from "@/lib/units/useWeightUnit";
import type { BodyweightLog } from "@/zod/schemas/workout/BodyweightSchema";
import { useMemo } from "react";

type Unit = "kg" | "lbs";

/** A logged weight in `to`. Logs from before units were stored use `fallback`. */
export function bodyweightIn(log: BodyweightLog, to: Unit, fallback: Unit): number {
  const from = log.unit ?? fallback;
  if (from === to) return log.bodyweight;
  const value = to === "kg" ? lbsToKg(log.bodyweight) : kgToLbs(log.bodyweight);
  return Math.round(value * 10) / 10;
}

/** All weigh-ins, oldest first, in one unit (the user's own by default). */
export default function useBodyweightLogs(unit?: Unit): BodyweightLog[] {
  const { workoutData } = useWorkoutContext();
  const { bodyweightLogs } = workoutData;
  const own = useWeightUnit();
  const to = unit ?? own;
  return useMemo(
    () =>
      bodyweightLogs
        .map((log) => ({ ...log, bodyweight: bodyweightIn(log, to, own), unit: to }))
        .sort((a, b) => a.date.getTime() - b.date.getTime()),
    [bodyweightLogs, to, own],
  );
}
