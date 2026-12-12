import { useMemo } from "react";
import { useMMKVString } from "react-native-mmkv";
import { storage } from "@/lib/storage/mmkv";
import { readCycleLog, withPeriod, withoutPeriod, type CycleLog, type PeriodEntry } from "./cycle";

/** Not owned by any sync adapter (lib/sync/adapters.ts): it never leaves the phone. */
export const CYCLE_KEY = "cycle_log";

function save(log: CycleLog): void {
  storage.set(CYCLE_KEY, JSON.stringify(log));
}

function read(): CycleLog {
  return readCycleLog(storage.getString(CYCLE_KEY));
}

export function useCycleLog(): CycleLog {
  const [raw] = useMMKVString(CYCLE_KEY, storage);
  return useMemo(() => readCycleLog(raw), [raw]);
}

export function setCycleTracking(enabled: boolean): void {
  save({ ...read(), enabled });
}

export function logPeriod(entry: PeriodEntry): void {
  save(withPeriod(read(), entry));
}

export function deletePeriod(start: string): void {
  save(withoutPeriod(read(), start));
}

/** Settings → Period tracking → Delete cycle data, and Reset Data. */
export function deleteCycleData(): void {
  storage.delete(CYCLE_KEY);
}
