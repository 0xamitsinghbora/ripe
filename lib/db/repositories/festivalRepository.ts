import { readJson, useStoredJson, writeJson } from "../../storage/mmkv";
import { FESTIVALS, type Festival } from "@/shared/nutrition/festivals";

const ALL_FESTIVALS: Festival[] = [...FESTIVALS];
const NO_FESTIVALS: string[] = [];

/** Festivals the user celebrates; all of them until they choose. */
export const KEPT_FESTIVALS_KEY = "kept_festivals";
/** Festivals ("festival:yyyy-mm-dd") already answered, so the card asks once. */
export const ANSWERED_FESTIVALS_KEY = "answered_festivals";

export function getKeptFestivals(): Festival[] {
  return readJson<Festival[]>(KEPT_FESTIVALS_KEY, [...FESTIVALS]);
}

export function useKeptFestivals(): Festival[] {
  const [kept] = useStoredJson<Festival[]>(KEPT_FESTIVALS_KEY, ALL_FESTIVALS);
  return kept;
}

export function setKeptFestivals(festivals: readonly Festival[]): void {
  writeJson(KEPT_FESTIVALS_KEY, FESTIVALS.filter((f) => festivals.includes(f)));
}

export function getAnsweredFestivals(): string[] {
  return readJson<string[]>(ANSWERED_FESTIVALS_KEY, []);
}

export function useAnsweredFestivals(): string[] {
  const [answered] = useStoredJson<string[]>(ANSWERED_FESTIVALS_KEY, NO_FESTIVALS);
  return answered;
}

export function markFestivalAnswered(key: string): void {
  const answered = getAnsweredFestivals();
  if (!answered.includes(key)) writeJson(ANSWERED_FESTIVALS_KEY, [...answered, key].slice(-40));
}

export function resetFestivals(): void {
  writeJson(KEPT_FESTIVALS_KEY, [...FESTIVALS]);
  writeJson(ANSWERED_FESTIVALS_KEY, []);
}
