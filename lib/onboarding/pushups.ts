import { PUSHUP_BANDS } from "@/shared/body/assessBody";
import type { ProfileData } from "@/shared/domain";

type Sex = ProfileData["sex"];
export type PushupBand = NonNullable<ProfileData["pushups"]>;

export const MAX_PUSHUPS = 100;

/** The saved band a count falls in (see `PUSHUP_BANDS`). */
export function pushupBand(sex: Sex, count: number): PushupBand {
  const [a, b, c] = PUSHUP_BANDS[sex];
  return count < a ? 0 : count < b ? 1 : count < c ? 2 : 3;
}

export type PushupRange = { label: string; min: number; max: number };

/** Quick picks: none at all, then the bands the workout plan uses. */
export function pushupRanges(sex: Sex): PushupRange[] {
  const [a, b, c] = PUSHUP_BANDS[sex];
  return [
    { label: "0", min: 0, max: 0 },
    { label: `1 to ${a - 1}`, min: 1, max: a - 1 },
    { label: `${a} to ${b - 1}`, min: a, max: b - 1 },
    { label: `${b} to ${c - 1}`, min: b, max: c - 1 },
    { label: `${c}+`, min: c, max: MAX_PUSHUPS },
  ];
}

/** Where the number starts when only the band is known (the count itself isn't saved). */
export function countForBand(sex: Sex, band: PushupBand): number {
  return band === 0 ? 0 : PUSHUP_BANDS[sex][band - 1];
}

/** What a count means for the workout plan, in words that match what the plan does with it. */
export function pushupLevel(sex: Sex, count: number): { name: string; meaning: string } {
  switch (pushupBand(sex, count)) {
    case 0:
      return count === 0
        ? { name: "Starting point", meaning: "We'll begin with wall push-ups" }
        : { name: "Building up", meaning: "Incline push-ups to start" };
    case 1:
      return { name: "Good base", meaning: "We'll start you on standard push-ups" };
    case 2:
      return { name: "Strong", meaning: "Harder variations are in" };
    case 3:
      return { name: "Very strong", meaning: "The hardest variations are in" };
  }
}
