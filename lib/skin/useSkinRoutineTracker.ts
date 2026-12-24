import { useCallback, useMemo } from "react";
import { trackEvent } from "@/lib/analytics";
import {
  appendSkinReaction,
  EMPTY_OWNED_PRODUCTS,
  EMPTY_PAUSED_ACTIVES,
  EMPTY_REACTIONS,
  EMPTY_ROUTINE_LOGS,
  SKIN_OWNED_PRODUCTS_KEY,
  SKIN_PAUSED_ACTIVES_KEY,
  SKIN_REACTIONS_KEY,
  SKIN_ROUTINE_LOGS_KEY,
  type SkinReactionEntry,
} from "@/lib/db/repositories/skinRepository";
import {
  computeSkinStreak,
  countConsistentDays,
  skinDayKey,
  toggleStepInLogs,
  type SkinPeriod,
  type SkinRoutineLogs,
} from "@/lib/skin/skinTrackerMath";
import { useStoredJson } from "@/lib/storage/mmkv";
import type { SkinConcern } from "@/shared/domain";
import {
  rampStatusFor,
  stepDownRoutine,
  type SkinClimate,
  type SkinOwnedProduct,
  type SkinReactionKind,
  type SkinRoutine,
  type SkinStepKind,
  type SkinToneBand,
} from "@/shared/skin/skinRoutine";

/**
 * Local-first daily AM/PM step check-offs, gentle streak/consistency counters,
 * 2-week ramp statuses, and deterministic reaction step-down.
 */
export default function useSkinRoutineTracker(params: {
  concerns: readonly SkinConcern[];
  routine: SkinRoutine;
  maternity?: boolean;
  climate?: SkinClimate;
  toneBand?: SkinToneBand;
  fragranceFree?: boolean;
}) {
  const { concerns, routine, maternity, climate, toneBand, fragranceFree } = params;
  const [logs, setLogs] = useStoredJson<SkinRoutineLogs>(SKIN_ROUTINE_LOGS_KEY, EMPTY_ROUTINE_LOGS);
  const [ownedProducts] = useStoredJson<SkinOwnedProduct[]>(
    SKIN_OWNED_PRODUCTS_KEY,
    EMPTY_OWNED_PRODUCTS,
  );
  const [pausedActives, setPausedActives] = useStoredJson<string[]>(
    SKIN_PAUSED_ACTIVES_KEY,
    EMPTY_PAUSED_ACTIVES,
  );
  const [reactions] = useStoredJson<SkinReactionEntry[]>(SKIN_REACTIONS_KEY, EMPTY_REACTIONS);

  const todayKey = skinDayKey();
  const todayLog = logs[todayKey] ?? { am: [], pm: [] };
  const streak = useMemo(() => computeSkinStreak(logs), [logs]);
  const consistentDays7d = useMemo(() => countConsistentDays(logs, 7), [logs]);

  const amDone = todayLog.am.length;
  const pmDone = todayLog.pm.length;
  const totalSteps = routine.am.length + routine.pm.length;
  const totalDone =
    routine.am.filter((s) => todayLog.am.includes(s.kind)).length +
    routine.pm.filter((s) => todayLog.pm.includes(s.kind)).length;

  const activeRamps = useMemo(
    () =>
      ownedProducts
        .map((product) => ({
          product,
          ramp: rampStatusFor(product.startedAt),
        }))
        .filter((item) => item.ramp.phase !== "settled"),
    [ownedProducts],
  );

  const toggleStep = useCallback(
    (period: SkinPeriod, stepKind: SkinStepKind) => {
      const periodSteps = period === "am" ? routine.am : routine.pm;
      const { nextLogs, completed, completedCount } = toggleStepInLogs(
        logs,
        todayKey,
        period,
        stepKind,
      );
      setLogs(nextLogs);
      trackEvent("skin_routine_step_logged", {
        period,
        step_kind: stepKind,
        completed,
        completed_count: completedCount,
        total_count: periodSteps.length,
      });
    },
    [logs, routine.am, routine.pm, setLogs, todayKey],
  );

  const reportReaction = useCallback(
    (kind: SkinReactionKind, note?: string) => {
      const result = stepDownRoutine(concerns, {
        maternity,
        climate,
        toneBand,
        fragranceFree,
        ownedProducts,
        pausedActives,
        reaction: kind,
      });
      if (result.nextPausedActives.length > 0) {
        setPausedActives(result.nextPausedActives);
      }
      appendSkinReaction({
        id: `rx-${Date.now()}`,
        dateKey: todayKey,
        kind,
        pausedActive: result.pausedActive,
        ...(note?.trim() ? { note: note.trim().slice(0, 240) } : {}),
        createdAt: new Date().toISOString(),
      });
      trackEvent("skin_reaction_logged", {
        kind,
        paused_active: result.pausedActive,
      });
      return result;
    },
    [climate, concerns, fragranceFree, maternity, ownedProducts, pausedActives, setPausedActives, todayKey, toneBand],
  );

  return {
    todayKey,
    todayLog,
    amDone,
    pmDone,
    totalDone,
    totalSteps,
    streak,
    consistentDays7d,
    activeRamps,
    reactions,
    toggleStep,
    reportReaction,
  };
}
