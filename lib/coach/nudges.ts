import { cyclePhase } from "@/lib/body/cycle";
import { useCycleLog } from "@/lib/body/cycleStore";
import { useMealPlan, useMealsOfDay, usePlanDay, useProfile } from "@/lib/db/hooks";
import { formatPrepTask, prepTasksForEvening } from "@/lib/mealPlan/prep";
import { dayKey, nextPlanMealIndex, planDayFor } from "@/lib/mealPlan/planDay";
import planMealLabel from "@/lib/mealPlan/planMealLabel";
import useFoodName from "@/lib/mealPlan/useFoodName";
import { calculateDayTotals } from "@/lib/nutrition/calculateDayTotals";
import { formatFluidParts } from "@/lib/nutrition/hydration";
import useDayWater from "@/lib/nutrition/useDayWater";
import { dayOf } from "@/lib/progress/streaks";
import { useStoredJson } from "@/lib/storage/mmkv";
import { buildCoachNudges, type CoachNudge, type NudgeFacts } from "./buildNudges";
import { dayRollover } from "@/shared/domain";

export type { CoachNudge, CoachNudgeKind } from "./buildNudges";

/** One record holding only the current day's dismissals: a new day overwrites it. */
const DISMISSED_KEY = "coach.dismissed";
type Dismissed = { day: string; ids: string[] };
const NONE_DISMISSED: Dismissed = { day: "", ids: [] };

/** Today's nudges, minus the dismissed ones, and a way to dismiss. */
export default function useCoachNudges(): { nudges: CoachNudge[]; dismiss: (id: string) => void } {
  const profile = useProfile();
  const data = profile.data;
  const rollover = dayRollover(data);
  const now = Date.now();
  const today = dayOf(now, rollover);
  const todayDate = new Date(today);
  const key = dayKey(todayDate);
  const meals = useMealsOfDay(today);
  const water = useDayWater(todayDate);
  const plan = useMealPlan();
  const planLog = usePlanDay(key);
  const foodName = useFoodName();
  const cycle = useCycleLog();
  const [stored, setDismissed] = useStoredJson<Dismissed>(DISMISSED_KEY, NONE_DISMISSED);
  const dismissed = stored.day === key ? stored.ids : NONE_DISMISSED.ids;

  let next: NudgeFacts["next"];
  let prepTonight: string[] = [];
  if (plan) {
    const day = planDayFor(plan, todayDate);
    const index = nextPlanMealIndex(day.meals, planLog, meals);
    if (index >= 0) {
      next = { slot: planMealLabel(day.meals[index], index, rollover), name: day.meals[index].name, day: String(day.ref), index };
    }
    prepTonight = prepTasksForEvening(plan, todayDate).map((task) =>
      formatPrepTask(task.kind, foodName(task.food))
    );
  }
  const waterText = formatFluidParts(water.totalMl, water.system);
  const waterTarget = formatFluidParts(water.targetMl, water.system);

  const isCycling = data?.sex === "female" && data.menopauseStage !== "menopause";
  const phase = isCycling && cycle.enabled ? cyclePhase(cycle.periods, now, data.menopauseStage, cycle.usualCycleDays) : undefined;
  const periodDay = phase && phase.day <= 3 ? phase.day : undefined;
  const hidesWeighIn =
    isCycling &&
    cycle.enabled &&
    cycle.hidesWaterDays !== false &&
    phase !== undefined &&
    (phase.day <= 3 || (phase.daysLeft >= 0 && phase.daysLeft <= 5));

  const all = buildCoachNudges(
    {
      hour: new Date(now).getHours(),
      prepTonight,
      next,
      loggedCount: meals.length,
      protein: { eaten: calculateDayTotals(meals).macros.protein, target: profile.targets.protein },
      water: {
        ml: water.totalMl,
        targetMl: water.targetMl,
        text: waterText.unit === waterTarget.unit ? waterText.value : `${waterText.value} ${waterText.unit}`,
        targetText: `${waterTarget.value} ${waterTarget.unit}`,
      },
      weighedAt: data?.weighedAt,
      startedAt: data?.phaseStartedAt,
      periodDay,
      offersLighterWorkouts: cycle.offersLighterWorkouts !== false,
      hidesWeighIn,
      now,
    },
  );

  return {
    nudges: all.filter((n) => !dismissed.includes(n.id)),
    dismiss: (id) => {
      setDismissed({ day: key, ids: [...new Set([...dismissed, id])] });
    },
  };
}
