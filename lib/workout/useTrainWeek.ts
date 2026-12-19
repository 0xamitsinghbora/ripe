import { useMemo } from "react";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { useProfile } from "@/lib/db/hooks";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import { activeWorkoutKit } from "@/lib/travel/travelMode";
import { shortWeekdays } from "@/lib/utils/weekdays";
import { nearestLength } from "./planSetup";
import { routineFor, scheduledDays } from "./routineDays";
import type { WorkoutRoutine } from "./sessionTypes";
import usePlanRoutines from "./usePlanRoutines";
import { upcomingWeekdays, weekStatus } from "./weekStatus";

type Today = { routine: WorkoutRoutine; state: "todo" | "done" | "rest" };

const exerciseCount = (n: number) => (n === 1 ? "1 exercise" : `${n} exercises`);

/** Everything the Train tab shows about this week: today's workout, the seven days and the routines. */
export default function useTrainWeek(now: number, hidePlan: boolean) {
  const { workoutHistory, routines: saved } = useWorkoutSession();
  const { plan, routines: fromPlan, today: planDay, deload } = usePlanRoutines();
  const sessionMinutes = activeWorkoutKit(useProfile().data).sessionMinutes;

  return useMemo(() => {
    const planned = hidePlan ? [] : fromPlan;
    const hasPlan = planned.length > 0;
    const trainingDays = hasPlan && plan?.weekdays?.length ? plan.weekdays : scheduledDays(saved);
    const upcoming = upcomingWeekdays(hasPlan ? plan?.weekdays : undefined, planDay, now, planned.length);

    let today: Today | undefined;
    let next: { title: string; weekday: number | undefined } | undefined;
    if (hasPlan) {
      today = { routine: planned[0].routine, state: planDay.done ? "done" : planDay.rest ? "rest" : "todo" };
      // A rest day's next session is the first one; after today's, it's the one that follows.
      const after = planDay.done ? planned[1 % planned.length] : planned[0];
      next = { title: after.routine.title, weekday: upcoming.at(0) };
    } else {
      const routine = routineFor(saved, now, workoutHistory);
      today = routine && { routine: routine.routine, state: routine.done ? "done" : "todo" };
    }

    const days = (index: number) => {
      // Once today's is done, its turn comes round last.
      const place = planDay.done ? (index + planned.length - 1) % planned.length : index;
      const weekday = upcoming.at(place);
      return upcoming.length > place && weekday !== undefined ? shortWeekdays([weekday]) : "";
    };

    return {
      hasPlan,
      today,
      next,
      minutes: nearestLength(sessionMinutes),
      deloadNote: hasPlan && deload.deloadRecommended ? "A lighter week: fewer sets, so you recover." : undefined,
      days: weekStatus(trainingDays, workoutHistory, now, getFirstDayOfWeek()),
      routines: [
        ...planned.map(({ routine }, i) => ({
          routine,
          detail: [exerciseCount(routine.exercises.length), days(i)].filter(Boolean).join(" · "),
        })),
        ...saved.map((routine) => ({
          routine,
          detail: [exerciseCount(routine.exercises.length), shortWeekdays(routine.weekdays ?? [])]
            .filter(Boolean)
            .join(" · "),
        })),
      ],
    };
  }, [hidePlan, fromPlan, plan?.weekdays, saved, planDay, now, workoutHistory, sessionMinutes, deload]);
}
