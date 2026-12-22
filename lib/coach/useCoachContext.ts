import { format } from "date-fns";
import { useCycleLog } from "@/lib/body/cycleStore";
import { coachCycleContext, remainingMacros } from "@/lib/coach/coachContextMath";
import { useMealPlan, useMealsOfDay, usePlanDay, useProfile } from "@/lib/db/hooks";
import { formatPrepTask, prepTasksForEvening } from "@/lib/mealPlan/prep";
import { dayKey, donePlanMeals, isFastingDate, planDayFor, planMealKey } from "@/lib/mealPlan/planDay";
import planMealLabel from "@/lib/mealPlan/planMealLabel";
import useFoodName from "@/lib/mealPlan/useFoodName";
import { useNotificationSettings } from "@/lib/notifications/notifications";
import { calculateDayTotals } from "@/lib/nutrition/calculateDayTotals";
import { withCalories } from "@/lib/nutrition/rebalanceMacros";
import { useDayCalorieTarget } from "@/lib/nutrition/useDayCalorieTarget";
import useDayWater from "@/lib/nutrition/useDayWater";
import { dayOf } from "@/lib/progress/streaks";
import getAge from "@/lib/utils/getAge";
import { DAY_MS } from "@/shared/math";
import type { CoachContext } from "@/shared/api";
import { dayRollover, isStepsOnly, maternityOf } from "@/shared/domain";

/**
 * Everything the coach may know, from what's on the phone: profile, targets,
 * today's logs and water, today's plan, kitchen/training constraints, tone, and
 * tonight's prep.
 */
export default function useCoachContext(): CoachContext {
  const profile = useProfile();
  const settings = useNotificationSettings();
  const data = profile.data;
  const rollover = dayRollover(data);
  const now = new Date();
  const today = dayOf(now.getTime(), rollover);
  const todayDate = new Date(today);
  const meals = useMealsOfDay(today);
  const water = useDayWater(todayDate);
  const dayTarget = useDayCalorieTarget(today);
  const cycle = useCycleLog();
  const plan = useMealPlan();
  const planLog = usePlanDay(dayKey(todayDate));
  const foodName = useFoodName();

  const totals = calculateDayTotals(meals).macros;
  const round = (n: number) => Math.round(n);
  const adjustedKcal = round(dayTarget.calories);
  const baseKcal = round(profile.targets.calories);
  const effectiveMacros =
    adjustedKcal > 0 && adjustedKcal !== baseKcal
      ? withCalories(
          {
            calories: baseKcal || adjustedKcal,
            protein: profile.targets.protein,
            carbs: profile.targets.carbs,
            fat: profile.targets.fat,
          },
          adjustedKcal,
        )
      : profile.targets;
  const targetsObj = {
    kcal: round(effectiveMacros.calories),
    proteinG: round(effectiveMacros.protein),
    carbsG: round(effectiveMacros.carbs),
    fatG: round(effectiveMacros.fat),
  };
  const eatenObj = {
    kcal: round(totals.calories),
    proteinG: round(totals.protein),
    carbsG: round(totals.carbs),
    fatG: round(totals.fat),
  };
  const cycleCtx = coachCycleContext(data, cycle, now.getTime());

  let planMeals: CoachContext["plan"];
  let prepTonight: string[] | undefined;
  let fasting = false;
  if (plan) {
    const day = planDayFor(plan, todayDate);
    fasting = isFastingDate(plan, todayDate);
    const done = donePlanMeals(day.meals, planLog, meals);
    planMeals = day.meals.map((meal, index) => {
      const key = planMealKey(meal, index);
      const status = planLog[key]?.status === "skipped" ? "skipped" : done.has(key) ? "eaten" : "ahead";
      return {
        slot: planMealLabel(meal, index, rollover),
        name: meal.name,
        kcal: round(meal.totalCalories),
        proteinG: round(meal.totalMacros?.protein ?? 0),
        status,
      };
    });
    const tasks = prepTasksForEvening(plan, todayDate).map((task) =>
      formatPrepTask(task.kind, foodName(task.food))
    );
    if (tasks.length) prepTonight = tasks;
  }

  const weekday = now.getDay();
  const isWeekend = weekday === 0 || weekday === 6;
  const cookingMinutes = isWeekend ? data?.cookingMinutes?.weekend : data?.cookingMinutes?.weekday;
  const motivations = data?.motivations ?? [];
  const eventDaysLeft =
    data?.eventDate && data.eventDate > now.getTime()
      ? Math.ceil((data.eventDate - now.getTime()) / DAY_MS)
      : undefined;
  const mealCooks =
    data?.mealCooks && Object.keys(data.mealCooks).length > 0
      ? Object.fromEntries(Object.entries(data.mealCooks))
      : undefined;

  return {
    now: { time: format(now, "HH:mm"), weekday: format(now, "EEEE") },
    profile: data
      ? {
          sex: data.sex,
          age: data.birthDate ? getAge(new Date(data.birthDate), now) : undefined,
          heightCm: Math.round(data.height * 100),
          weightKg: round(data.weight),
          targetWeightKg: data.targetWeight ? round(data.targetWeight) : undefined,
          goal: data.goal,
          goalBody: data.goalOption,
          pace: data.pace,
          eventDaysLeft,
          diet: data.dietaryPreference,
          cuisine: data.culinaryPreference,
          allergies: data.allergies?.filter((a) => a !== "none"),
          dislikes: data.dislikedFoods?.slice(0, 30),
          country: data.country,
          region: data.indianRegion,
          activity: data.activityLevel,
          dailyMovement: data.dailyMovement,
          weeklyWorkouts: data.weeklyWorkouts,
          trainingExperience: data.resistanceTrainingExperience,
          trainingFocus: data.trainingFocus,
          dietStepsOnly: isStepsOnly(data) ? true : undefined,
          workoutEquipment: data.workoutEquipment?.slice(0, 12),
          workoutSessionMinutes: data.workoutSessionMinutes,
          injuries: data.injuries?.slice(0, 10),
          menopauseStage: data.menopauseStage,
          conditions: [maternityOf(data), ...(data.lifestyleConditions ?? [])].filter((c) => c !== undefined).slice(0, 10),
          skinConcerns: data.skinConcerns?.length ? data.skinConcerns : undefined,
          motivations: motivations.length > 0 ? motivations : undefined,
          cookingMinutes,
          mealCooks,
          travel: data.travel?.active ? { active: true, foodSetup: data.travel.foodSetup } : undefined,
          nudgeTone: settings.nudgeTone,
          fasting: fasting || data.ramzanMode === true ? true : undefined,
        }
      : { sex: "male", nudgeTone: "balanced" },
    targets: {
      ...targetsObj,
      waterMl: round(water.targetMl),
    },
    today: {
      eaten: eatenObj,
      remaining: remainingMacros(targetsObj, eatenObj),
      waterMl: round(water.totalMl),
      logged: meals.flatMap((m) => (m.name ? [m.name.slice(0, 120)] : [])).slice(-30),
    },
    ...(cycleCtx ? { cycle: cycleCtx } : {}),
    ...(planMeals ? { plan: planMeals } : {}),
    ...(prepTonight ? { prepTonight } : {}),
  };
}
