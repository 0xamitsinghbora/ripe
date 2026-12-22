import {
  pruneAdjustments,
  type DayAdjustment,
  type PlanPause,
} from "@/shared/nutrition/dayTargets";
import { readJson, useStoredJson, writeJson } from "../../storage/mmkv";

/**
 * Per-day calorie changes and the plan pause (MMKV). The math lives in
 * shared/nutrition/dayTargets.ts; this only stores it.
 */
export const DAY_TARGETS_KEY = "day_targets";

export type DayTargetsState = {
  adjustments: DayAdjustment[];
  pause?: PlanPause;
};

export const EMPTY_DAY_TARGETS: DayTargetsState = { adjustments: [] };

export function getDayTargets(): DayTargetsState {
  return readJson<DayTargetsState>(DAY_TARGETS_KEY, EMPTY_DAY_TARGETS);
}

export function useDayTargets(): DayTargetsState {
  const [state] = useStoredJson<DayTargetsState>(DAY_TARGETS_KEY, EMPTY_DAY_TARGETS);
  return state;
}

function save(state: DayTargetsState): void {
  writeJson(DAY_TARGETS_KEY, state);
}

/** Adds adjustments, dropping days already past. */
export function addDayAdjustments(list: readonly DayAdjustment[], today: number): void {
  const state = getDayTargets();
  save({ ...state, adjustments: pruneAdjustments([...state.adjustments, ...list], today) });
}

/** Removes every adjustment one action made (Undo, or "No thanks"). */
export function removeDayAdjustments(id: string): void {
  const state = getDayTargets();
  save({ ...state, adjustments: state.adjustments.filter((a) => a.id !== id) });
}

export function setPlanPause(pause: PlanPause): void {
  save({ ...getDayTargets(), pause });
}

export function clearPlanPause(): void {
  const { pause: _ended, ...rest } = getDayTargets();
  save(rest);
}

export function resetDayTargets(): void {
  writeJson(DAY_TARGETS_KEY, EMPTY_DAY_TARGETS);
}
