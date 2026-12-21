import { differenceInCalendarDays, parseISO } from "date-fns";
import type { CycleLog, PeriodEntry } from "@/lib/body/cycle";
import type { MenopauseStage } from "@/shared/domain";
import { EXERCISE_LIBRARY } from "@/shared/planning/exerciseLibrary";
import type { WorkoutDay } from "@/shared/plans";

/** The first days of a period, when a lighter session is offered. */
const GENTLE_DAYS = 3;

/** Today's period entry when `at` is in its first days; only with the period log on for cycling users. */
export function periodDayOf(
  at: number,
  log: CycleLog,
  profile?: { sex?: string; menopauseStage?: MenopauseStage },
): PeriodEntry | null {
  if (profile && (profile.sex !== "female" || profile.menopauseStage === "menopause")) return null;
  if (!log.enabled || log.offersLighterWorkouts === false) return null;
  const day = new Date(at);
  for (const p of log.periods) {
    const offset = differenceInCalendarDays(day, parseISO(p.start));
    if (offset >= 0 && offset < GENTLE_DAYS) return p;
  }
  return null;
}

const byName = new Map(EXERCISE_LIBRARY.map((e) => [e.name.toLowerCase(), e]));

/**
 * The same session made gentler for a period day, offered, never forced:
 * fewer sets (fewer still with a heavy flow or cramps), no jumping, and
 * the heaviest lifts kept to 2 sets. Training on a period is safe; this is
 * for days that feel rough.
 */
export function gentlerSession(day: WorkoutDay, period: Pick<PeriodEntry, "flow" | "symptoms">): WorkoutDay {
  const rough = period.flow === "heavy" || period.symptoms?.includes("cramps") === true;
  const scale = rough ? 0.6 : 0.75;
  const exercises = day.exercises
    .filter((ex) => !byName.get(ex.name.toLowerCase())?.jointStressTags.includes("high_impact"))
    .map((ex) => {
      const heavy = byName.get(ex.name.toLowerCase())?.fatigue === 3;
      const sets = Math.max(1, Math.min(heavy ? 2 : ex.sets, Math.round(ex.sets * scale)));
      return { ...ex, sets };
    });
  return {
    ...day,
    name: `${day.name} (lighter)`,
    exercises,
  };
}
