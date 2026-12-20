import { MEALS_PER_DAY_OPTIONS, type MealsPerDay } from "@/shared/plans/idealMealsPerDay";
import type { Goal } from "@/shared/domain";
import type { WeeklyReport } from "./weeklyReport";
import { formatInteger } from "@/shared/math";

/** What "Add to my plan" does for the week's one thing. */
export type WeeklyAction =
  /** Plan one more meal a day (a protein snack); the plan is then made again. */
  | { kind: "add_snack"; mealsPerDay: MealsPerDay }
  /** Turn meal reminders on. */
  | { kind: "meal_reminders" }
  /** Add the 20-minute starter session to the training week. */
  | { kind: "short_workout" };

export type WeeklyInsight = {
  kind: "log_more" | "protein" | "calories_over" | "calories_under" | "training" | "keep_going";
  title: string;
  body: string;
  action?: { label: string; action: WeeklyAction };
};

type InsightContext = {
  /** Meals a day the current plan uses. */
  mealsPerDay: number;
  mealRemindersOn: boolean;
  /** Training days a week the workout plan asks for; unset without a plan. */
  plannedWorkoutDays?: number;
};

const fmt = (n: number) => formatInteger(n);

/**
 * The single most useful thing to change next week, in order: log enough to
 * judge, then protein, then calories, then training. Null in the first two
 * days of a week, when there is too little to say.
 */
export function weeklyOneThing(report: WeeklyReport, ctx: InsightContext): WeeklyInsight | null {
  if (report.daysElapsed < 3) return null;
  const { daysLogged, daysElapsed, avgCalories, avgProtein, targetCalories, targetProtein } = report;

  if (daysLogged < Math.ceil(daysElapsed / 2)) {
    return {
      kind: "log_more",
      title: "Log on more days",
      body: `You logged ${daysLogged} of ${daysElapsed} days. With 5 logged days a week, your targets can adjust to you.`,
      ...(ctx.mealRemindersOn
        ? {}
        : { action: { label: "Turn on meal reminders", action: { kind: "meal_reminders" as const } } }),
    };
  }

  if (avgProtein !== undefined && targetProtein > 0 && avgProtein < targetProtein * 0.85) {
    const next = MEALS_PER_DAY_OPTIONS.find((n) => n > ctx.mealsPerDay);
    return {
      kind: "protein",
      title: "Add protein",
      body: `Protein averaged ${fmt(avgProtein)} g of your ${fmt(targetProtein)} g. A protein snack closes most of the gap.`,
      ...(next ? { action: { label: "Add a protein snack to my plan", action: { kind: "add_snack" as const, mealsPerDay: next } } } : {}),
    };
  }

  if (avgCalories !== undefined && targetCalories > 0) {
    const gap = avgCalories - targetCalories;
    if (gap > targetCalories * 0.1) {
      return {
        kind: "calories_over",
        title: "Bring calories closer",
        body: `You averaged about ${fmt(gap)} kcal over your target. Planned meals make that easier than guessing.`,
      };
    }
    if (-gap > targetCalories * 0.2) {
      return {
        kind: "calories_under",
        title: "Eat a little more",
        body: `You averaged about ${fmt(-gap)} kcal under your target. Eating too little makes progress harder to keep.`,
      };
    }
  }

  if (ctx.plannedWorkoutDays && report.workoutDays < Math.ceil(ctx.plannedWorkoutDays / 2)) {
    return {
      kind: "training",
      title: "Fit in a short session",
      body: `You trained ${report.workoutDays} of ${ctx.plannedWorkoutDays} planned days. A 20-minute session still counts.`,
      action: { label: "Add a 20-minute session", action: { kind: "short_workout" } },
    };
  }

  return { kind: "keep_going", title: "Same again next week", body: "Your week was on track. Keep the same routine." };
}

/** Why the calorie target moved during the week, for the report. Null when it didn't. */
export function targetChangeNote(
  history: readonly { at: number; kcal: number }[],
  week: { start: number; end: number },
  context: { goal?: Goal; weightChangeKg?: number },
): { fromKcal: number; toKcal: number; text: string } | null {
  const sorted = [...history].sort((a, b) => a.at - b.at);
  const before = sorted.filter((h) => h.at < week.start).at(-1);
  const during = sorted.filter((h) => h.at >= week.start && h.at < week.end);
  const last = during.at(-1);
  const first = before ?? during[0];
  if (!last || last === first || Math.abs(last.kcal - first.kcal) < 10) return null;

  const down = last.kcal < first.kcal;
  const change = `Your daily target went from ${fmt(first.kcal)} to ${fmt(last.kcal)} kcal.`;
  const kg = context.weightChangeKg;
  let why: string;
  if (context.goal === "lose" && down) {
    why = kg !== undefined && kg > -0.2 ? "Your weight held steady, so we trimmed it to keep you moving." : "Your body needs a little less as you get lighter.";
  } else if (context.goal === "lose") {
    why = "You were losing faster than is easy to keep, so we eased it.";
  } else if (context.goal === "gain" && !down) {
    why = "Your weight wasn't moving up, so we added to it.";
  } else if (context.goal === "gain") {
    why = "You were gaining faster than planned, so we eased it.";
  } else {
    why = "It follows what your weigh-ins show you actually need.";
  }
  return { fromKcal: first.kcal, toKcal: last.kcal, text: `${change} ${why}` };
}
