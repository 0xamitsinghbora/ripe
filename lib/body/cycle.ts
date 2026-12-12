import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import type { MenopauseStage } from "@/shared/domain";

/**
 * The opt-in period log (ISS-031). Kept on this phone only: its storage key
 * is not one the sync adapters own, so it never reaches the server. Ripe uses
 * it for one thing: knowing when a weight jump is likely water, not fat.
 */

export const FLOWS = ["light", "medium", "heavy"] as const;
export type Flow = (typeof FLOWS)[number];

export const CYCLE_SYMPTOMS = ["cramps", "bloating", "cravings", "headache", "tired", "low_mood"] as const;
export type CycleSymptom = (typeof CYCLE_SYMPTOMS)[number];

export type PeriodEntry = {
  /** First day of the period, local "yyyy-MM-dd". */
  start: string;
  flow?: Flow;
  symptoms?: CycleSymptom[];
};

export type CycleLog = {
  enabled: boolean;
  /** Oldest first. */
  periods: PeriodEntry[];
};

export const EMPTY_CYCLE_LOG: CycleLog = { enabled: false, periods: [] };

/** Cycles counted as cycles; a gap outside this is a missed log or a skipped period. */
const MIN_CYCLE = 21;
const MAX_CYCLE = 45;
/** In perimenopause, wider 45–90 day intervals remain typical transitions rather than missed logs. */
const MAX_PERIMENOPAUSE_CYCLE = 90;
const USUAL_CYCLE = 28;
/** Recent cycles that set the usual length. */
const RECENT_CYCLES = 6;
/** About two years of periods. */
const MAX_PERIODS = 30;
/**
 * Water is held from about five days before a period to its second day; the
 * scale can read 1–2 kg higher with no change in fat.
 */
export const WATER_DAYS_BEFORE = 5;
export const WATER_DAYS_AFTER = 2;
/**
 * With the period log on, the burn is measured over at least this many days,
 * so a cycle's water swing evens out instead of reading as a plateau or a gain.
 */
export const CYCLE_SPAN_DAYS = 21;

export function dayKeyOf(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

function starts(periods: readonly PeriodEntry[]): Date[] {
  return periods.map((p) => parseISO(p.start)).sort((a, b) => a.getTime() - b.getTime());
}

/** The usual cycle in days: the median of recent believable gaps, else 28. */
export function cycleLength(periods: readonly PeriodEntry[], stage?: MenopauseStage): number {
  const maxGap = stage === "perimenopause" ? MAX_PERIMENOPAUSE_CYCLE : MAX_CYCLE;
  const s = starts(periods);
  const gaps = s
    .slice(1)
    .map((d, i) => differenceInCalendarDays(d, s[i]))
    .filter((g) => g >= MIN_CYCLE && g <= maxGap)
    .slice(-RECENT_CYCLES)
    .sort((a, b) => a - b);
  if (gaps.length === 0) return USUAL_CYCLE;
  const mid = Math.floor(gaps.length / 2);
  return gaps.length % 2 ? gaps[mid] : Math.round((gaps[mid - 1] + gaps[mid]) / 2);
}

/** When the next period is expected, from the last one and the usual cycle. */
export function nextPeriodStart(periods: readonly PeriodEntry[], stage?: MenopauseStage): Date | undefined {
  if (stage === "menopause") return undefined;
  const last = starts(periods).at(-1);
  return last ? addDays(last, cycleLength(periods, stage)) : undefined;
}

/**
 * Whether `at` falls in a likely water-retention window: the days around a
 * logged period, or around the next expected one.
 */
export function isWaterDay(at: number, periods: readonly PeriodEntry[], stage?: MenopauseStage): boolean {
  if (stage === "menopause") return false;
  const day = new Date(at);
  const next = nextPeriodStart(periods, stage);
  const around = [...starts(periods), ...(next ? [next] : [])];
  return around.some((start) => {
    const offset = differenceInCalendarDays(day, start);
    return offset >= -WATER_DAYS_BEFORE && offset <= WATER_DAYS_AFTER;
  });
}

/** The log with a period added, or the same day's entry replaced. */
export function withPeriod(log: CycleLog, entry: PeriodEntry): CycleLog {
  const periods = [...log.periods.filter((p) => p.start !== entry.start), entry]
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(-MAX_PERIODS);
  return { ...log, periods };
}

export function withoutPeriod(log: CycleLog, start: string): CycleLog {
  return { ...log, periods: log.periods.filter((p) => p.start !== start) };
}

/** Read from storage; anything malformed is dropped rather than trusted. */
export function readCycleLog(raw: string | undefined): CycleLog {
  if (!raw) return EMPTY_CYCLE_LOG;
  try {
    const parsed = JSON.parse(raw) as Partial<CycleLog>;
    const periods = Array.isArray(parsed.periods)
      ? parsed.periods.filter((p): p is PeriodEntry => typeof p.start === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.start))
      : [];
    return { enabled: parsed.enabled === true, periods };
  } catch {
    return EMPTY_CYCLE_LOG;
  }
}

/** Cycles usually run 24–38 days and vary by no more than about 9 (FIGO). */
const REGULAR_MIN = 24;
const REGULAR_MAX = 38;
const REGULAR_SPREAD = 9;
/** Cycles needed before calling them irregular. */
const CYCLES_TO_JUDGE = 3;
/** No period for this long is worth a doctor's look (regular cycle). */
const ABSENT_DAYS = 90;
/** 12 months without a period marks menopause (clinical definition). */
const MENOPAUSE_YEAR_DAYS = 365;
/** A gap longer than this is a forgotten log, not a cycle, when judging spread. */
const MAX_JUDGED_GAP = 90;

/**
 * When the log is worth showing a gynaecologist (ISS-031):
 * - Regular: no period for 3 months, or cycles outside 24–38 days / spread > 9.
 * - Perimenopause: erratic 45–90d intervals are expected transitions; after 12 months
 *   without bleeding, suggest updating to Menopause.
 * - Menopause: any newly logged bleeding warrants a doctor's visit.
 */
export function cycleConcern(
  periods: readonly PeriodEntry[],
  now = Date.now(),
  stage?: MenopauseStage
): "absent" | "irregular" | "menopause_year" | "postmenopausal" | undefined {
  const s = starts(periods);
  const last = s.at(-1);
  if (!last) return undefined;
  if (stage === "menopause") {
    return differenceInCalendarDays(new Date(now), last) <= MENOPAUSE_YEAR_DAYS ? "postmenopausal" : undefined;
  }
  const daysSince = differenceInCalendarDays(new Date(now), last);
  if (stage === "perimenopause") {
    return daysSince >= MENOPAUSE_YEAR_DAYS ? "menopause_year" : undefined;
  }
  if (daysSince >= ABSENT_DAYS) return "absent";
  const gaps = s
    .slice(1)
    .map((d, i) => differenceInCalendarDays(d, s[i]))
    .filter((g) => g <= MAX_JUDGED_GAP)
    .slice(-RECENT_CYCLES);
  if (gaps.length < CYCLES_TO_JUDGE) return undefined;
  const outOfRange = gaps.some((g) => g < REGULAR_MIN || g > REGULAR_MAX);
  const spread = Math.max(...gaps) - Math.min(...gaps);
  return outOfRange || spread > REGULAR_SPREAD ? "irregular" : undefined;
}
