import { createJsonStore, useStoredJson } from "@/lib/storage/mmkv";
import { EMPTY_CYCLE_LOG, withPeriod, withoutPeriod, type CycleLog, type PeriodEntry } from "./cycle";

/** Local-only period log: it never leaves the phone. */
const store = createJsonStore<CycleLog>("cycle_log", EMPTY_CYCLE_LOG);

export const getCycleLog = store.get;

export function useCycleLog(): CycleLog {
  return useStoredJson(store.key, EMPTY_CYCLE_LOG)[0];
}

export function setCycleTracking(enabled: boolean): void {
  store.save({ ...store.get(), enabled });
}

export function setHidesWaterDays(hidesWaterDays: boolean): void {
  store.save({ ...store.get(), hidesWaterDays });
}

export function setOffersLighterWorkouts(offersLighterWorkouts: boolean): void {
  store.save({ ...store.get(), offersLighterWorkouts });
}

export function setAdjustTargetsByPhase(adjustTargetsByPhase: boolean): void {
  store.save({ ...store.get(), adjustTargetsByPhase });
}

export function setUsualCycleDays(usualCycleDays: number | undefined): void {
  store.save({ ...store.get(), usualCycleDays });
}

export function logPeriod(entry: PeriodEntry): void {
  store.save(withPeriod(store.get(), entry));
}

export function deletePeriod(start: string): void {
  store.save(withoutPeriod(store.get(), start));
}

/** Settings → Period tracking → Delete cycle data, and Reset Data. */
export const deleteCycleData = store.clear;
