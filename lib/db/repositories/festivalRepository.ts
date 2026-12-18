import { readJson, writeJson } from "../../storage/mmkv";
import { FESTIVALS, type Festival } from "@/shared/nutrition/festivals";

/** Festivals the user celebrates; all of them until they choose. */
export const KEPT_FESTIVALS_KEY = "kept_festivals";
/** Festivals ("festival:yyyy-mm-dd") already answered, so the card asks once. */
export const ANSWERED_FESTIVALS_KEY = "answered_festivals";

export function getKeptFestivals(): Festival[] {
  return readJson<Festival[]>(KEPT_FESTIVALS_KEY, [...FESTIVALS]);
}

export function setKeptFestivals(festivals: readonly Festival[]): void {
  writeJson(KEPT_FESTIVALS_KEY, FESTIVALS.filter((f) => festivals.includes(f)));
}

export function isFestivalAnswered(key: string): boolean {
  return readJson<string[]>(ANSWERED_FESTIVALS_KEY, []).includes(key);
}

export function markFestivalAnswered(key: string): void {
  const answered = readJson<string[]>(ANSWERED_FESTIVALS_KEY, []);
  if (!answered.includes(key)) writeJson(ANSWERED_FESTIVALS_KEY, [...answered, key].slice(-40));
}

export function resetFestivals(): void {
  writeJson(KEPT_FESTIVALS_KEY, [...FESTIVALS]);
  writeJson(ANSWERED_FESTIVALS_KEY, []);
}
