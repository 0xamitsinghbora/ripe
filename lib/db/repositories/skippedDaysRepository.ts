import { readJson, writeJson } from "../../storage/mmkv";

/**
 * Days (local midnight ms) the streak passes over: a break the user came
 * back from, or a finished plan pause. They also don't count as days the
 * user could have logged in the weekly report.
 */
export const SKIPPED_DAYS_KEY = "skipped_days";
/** About a year; older days can't affect a streak shown today. */
const KEEP = 366;

export function getSkippedDays(): number[] {
  return readJson<number[]>(SKIPPED_DAYS_KEY, []);
}

export function addSkippedDays(days: readonly number[]): void {
  const all = [...new Set([...getSkippedDays(), ...days])].sort((a, b) => a - b).slice(-KEEP);
  writeJson(SKIPPED_DAYS_KEY, all);
}

export function resetSkippedDays(): void {
  writeJson(SKIPPED_DAYS_KEY, []);
}
