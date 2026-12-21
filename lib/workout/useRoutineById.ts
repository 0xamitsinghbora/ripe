import { useMemo } from "react";
import { useCycleLog } from "@/lib/body/cycleStore";
import { useProfile } from "@/lib/db/hooks";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { dayRoutine } from "./dayRoutine";
import { gentlerSession, periodDayOf } from "./periodDay";
import type { WorkoutRoutine } from "./sessionTypes";
import usePlanRoutines from "./usePlanRoutines";
import useStarterRoutine, { STARTER_ROUTINE_ID } from "./useStarterRoutine";

type Found = {
  routine: WorkoutRoutine | undefined;
  /** Where it comes from: the plan's day, the user's own list, or the starter. */
  source: { kind: "plan"; dayIndex: number } | { kind: "saved" } | { kind: "starter" } | { kind: "missing" };
};

/** The workout a preview shows. `lighter` is the gentler version offered on a period day. */
export default function useRoutineById(id: string | undefined, lighter = false): Found {
  const { routines: saved } = useWorkoutSession();
  const { plan, routines: planned, deload, progressionTargets } = usePlanRoutines();
  const starter = useStarterRoutine();
  const cycle = useCycleLog();
  const profileData = useProfile().data;

  return useMemo<Found>(() => {
    if (id === STARTER_ROUTINE_ID) return { routine: starter, source: { kind: "starter" } };
    const fromPlan = planned.find((r) => r.routine.id === id);
    if (fromPlan) {
      const source = { kind: "plan", dayIndex: fromPlan.dayIndex } as const;
      const day = plan?.days[fromPlan.dayIndex];
      const period = lighter ? periodDayOf(Date.now(), cycle, profileData) : null;
      // The plan day's own id, so finishing it counts as that day.
      const applyDeload = (sets: number) =>
        deload.deloadRecommended ? Math.max(1, Math.round(sets * deload.setScale)) : sets;
      if (day && period) {
        return {
          routine: dayRoutine(gentlerSession(day, period), fromPlan.routine.id, applyDeload, progressionTargets),
          source,
        };
      }
      return { routine: fromPlan.routine, source };
    }
    const own = saved.find((r) => r.id === id);
    return own ? { routine: own, source: { kind: "saved" } } : { routine: undefined, source: { kind: "missing" } };
  }, [id, lighter, starter, planned, plan, deload.deloadRecommended, deload.setScale, progressionTargets, cycle, profileData, saved]);
}
