import { readJson, writeJson } from "@/lib/storage/mmkv";

const KEY = "notification_answered_taps";
const KEEP = 20;

/**
 * True the first time a tap is claimed, false after. Stored, not in memory:
 * a tap answered while the app was closed can be delivered again when it
 * opens, and the meal must not be logged twice.
 */
export function claimTap(key: string): boolean {
  const answered = readJson<string[]>(KEY, []);
  if (answered.includes(key)) return false;
  writeJson(KEY, [...answered, key].slice(-KEEP));
  return true;
}
