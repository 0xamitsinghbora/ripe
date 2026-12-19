import { PORTION_SIZES, type PortionSize } from "@/lib/meal/portions";
import { readJson, writeJson } from "../../storage/mmkv";

/** The size picked last for each food ("roti": "large"), so it's the same next time. */
export const PORTION_SIZES_KEY = "portion_sizes";

export function getPortionSize(food: string): PortionSize {
  const saved = readJson<Record<string, string>>(PORTION_SIZES_KEY, {})[food];
  return PORTION_SIZES.find((size) => size === saved) ?? "medium";
}

export function setPortionSize(food: string, size: PortionSize): void {
  writeJson(PORTION_SIZES_KEY, { ...readJson<Record<string, string>>(PORTION_SIZES_KEY, {}), [food]: size });
}

export function resetPortionSizes(): void {
  writeJson(PORTION_SIZES_KEY, {});
}
