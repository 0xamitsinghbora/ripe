import { canLogPeriod, cyclePhase, dayKeyOf, isWaterDay, type CycleLog } from "@/lib/body/cycle";
import type { CoachContext } from "@/shared/api";
import type { MenopauseStage } from "@/shared/domain";

type MacroSet = { kcal: number; proteinG: number; carbsG: number; fatG: number };

/** Effective target minus eaten macros, rounded to whole numbers. */
export function remainingMacros(targets: MacroSet, eaten: MacroSet): MacroSet {
  return {
    kcal: Math.round(targets.kcal - eaten.kcal),
    proteinG: Math.round(targets.proteinG - eaten.proteinG),
    carbsG: Math.round(targets.carbsG - eaten.carbsG),
    fatG: Math.round(targets.fatG - eaten.fatG),
  };
}

/** Optional cycle snapshot for the coach when period tracking is enabled. */
export function coachCycleContext(
  profile: { sex?: string; menopauseStage?: MenopauseStage } | undefined,
  cycle: CycleLog,
  nowMs: number,
): CoachContext["cycle"] | undefined {
  if (!canLogPeriod(profile) || !cycle.enabled) return undefined;
  const phase = cyclePhase(cycle.periods, nowMs, profile?.menopauseStage, cycle.usualCycleDays);
  if (!phase) return undefined;

  const todayKey = dayKeyOf(new Date(nowMs));
  const latest = cycle.periods.find((p) => p.start === todayKey) ?? cycle.periods.at(-1);
  const inPeriod = phase.day <= 5;
  const water = isWaterDay(nowMs, cycle.periods, profile?.menopauseStage, cycle.usualCycleDays);

  return {
    day: phase.day,
    lengthDays: phase.length,
    ...(inPeriod && latest?.flow ? { flow: latest.flow } : {}),
    ...(inPeriod && latest?.symptoms?.length ? { symptoms: latest.symptoms } : {}),
    ...(water ? { isWaterDay: true } : {}),
  };
}
