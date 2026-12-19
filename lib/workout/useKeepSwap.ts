import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { getActiveWorkoutPlan, saveActiveWorkoutPlan } from "@/lib/db/repositories/workoutPlanRepository";
import { PLAN_ROUTINE_PREFIX } from "./planToday";
import { asTemplate, swapInPlan, type SwapChoice } from "./swapCandidates";

/**
 * Keeps a swap for good: in the plan's day, or in the saved routine the
 * workout came from. Returns how to undo it, or undefined when there is
 * nothing to change.
 */
export default function useKeepSwap() {
  const { routines, saveRoutine } = useWorkoutSession();
  return (routineId: string | undefined, from: string, to: SwapChoice): (() => void) | undefined => {
    if (routineId?.startsWith(PLAN_ROUTINE_PREFIX)) {
      const plan = getActiveWorkoutPlan();
      if (!plan) return undefined;
      saveActiveWorkoutPlan(swapInPlan(plan, Number(routineId.slice(PLAN_ROUTINE_PREFIX.length)), from, to));
      return () => {
        saveActiveWorkoutPlan(plan);
      };
    }
    const routine = routines.find((r) => r.id === routineId);
    if (!routine) return undefined;
    const name = from.toLowerCase();
    const exercises = routine.exercises.map((ex) => (ex.exerciseName.toLowerCase() === name ? asTemplate(to, ex) : ex));
    saveRoutine({ ...routine, exercises }, { quiet: true });
    return () => {
      saveRoutine(routine, { quiet: true });
    };
  };
}
