import type { MeasurementSystem, ProfileData, TapeEntry } from "@/shared/domain";
import { cmToIn } from "@/lib/units/conversions";

export const TAPE_KEYS = ["waist", "neck", "hip"] as const;
export type TapeKey = (typeof TAPE_KEYS)[number];

export const TAPE_LABELS: Record<TapeKey, string> = { waist: "Waist", neck: "Neck", hip: "Hips" };

const shortDay = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });

const inUnit = (cm: number, system: MeasurementSystem | undefined) => Math.round(system === "imperial" ? cmToIn(cm) : cm);

/** Change from the first time with the tape to the last, in whole cm or inches. Undefined with only one. */
export function tapeChange(
  entries: readonly TapeEntry[],
  key: TapeKey,
  system: MeasurementSystem | undefined,
): number | undefined {
  const first = entries.at(0);
  const last = entries.at(-1);
  if (!first || !last || entries.length < 2) return undefined;
  return inUnit(last[key], system) - inUnit(first[key], system);
}

/** "−1", "+2", "0". */
export function signed(change: number): string {
  return change === 0 ? "0" : `${change < 0 ? "−" : "+"}${Math.abs(change)}`;
}

/** "−3 cm since 1 Dec", only when the waist went down. */
export function waistPill(entries: readonly TapeEntry[], system: MeasurementSystem | undefined): string | undefined {
  const change = tapeChange(entries, "waist", system);
  const first = entries.at(0);
  if (change === undefined || change >= 0 || !first) return undefined;
  return `${signed(change)} ${system === "imperial" ? "in" : "cm"} since ${shortDay.format(first.at)}`;
}

/**
 * The measuring times to show. Profiles from before times were kept have only
 * their latest numbers: those stand in as one entry once a new one is added.
 */
export function withEarlier(
  entries: readonly TapeEntry[] | undefined,
  data: Pick<ProfileData, "neck" | "waist" | "hip">,
  at: number,
): TapeEntry[] {
  if (entries?.length) return [...entries];
  const { neck, waist, hip } = data;
  return neck === undefined || waist === undefined || hip === undefined ? [] : [{ at, neck, waist, hip }];
}
