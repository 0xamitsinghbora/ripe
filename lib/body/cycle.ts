import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import type { CycleSubPhase, MaternityStage, MenopauseStage, WeightUnit } from "@/shared/domain";
import { median } from "@/shared/math";

/**
 * The opt-in period log. Kept on this phone only. Ripe uses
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
  /** Off: weigh-ins around a period count like any other. On unless turned off. */
  hidesWaterDays?: boolean;
  /** Off: Train doesn't offer a lighter workout on days 1-3. On unless turned off. */
  offersLighterWorkouts?: boolean;
  /** Off: daily calorie, macro, water, and iron targets stay flat across phases. On unless turned off. */
  adjustTargetsByPhase?: boolean;
  /** User-entered typical cycle length (21–90 days), used before ≥2 cycles are logged. */
  usualCycleDays?: number;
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
const WATER_DAYS_BEFORE = 5;
const WATER_DAYS_AFTER = 2;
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

/** The usual cycle in days: the median of recent believable gaps, else user-entered / 28. */
export function cycleLength(
  periods: readonly PeriodEntry[],
  stage?: MenopauseStage,
  fallbackDays?: number,
): number {
  const maxGap = stage === "perimenopause" ? MAX_PERIMENOPAUSE_CYCLE : MAX_CYCLE;
  const s = starts(periods);
  const gaps = s
    .slice(1)
    .map((d, i) => differenceInCalendarDays(d, s[i]))
    .filter((g) => g >= MIN_CYCLE && g <= maxGap)
    .slice(-RECENT_CYCLES);
  if (gaps.length === 0) {
    return fallbackDays !== undefined && fallbackDays >= MIN_CYCLE && fallbackDays <= MAX_PERIMENOPAUSE_CYCLE
      ? Math.round(fallbackDays)
      : USUAL_CYCLE;
  }
  return Math.round(median(gaps));
}

/** When the next period is expected, from the last one and the usual cycle. */
export function nextPeriodStart(
  periods: readonly PeriodEntry[],
  stage?: MenopauseStage,
  fallbackDays?: number,
): Date | undefined {
  if (stage === "menopause") return undefined;
  const last = starts(periods).at(-1);
  return last ? addDays(last, cycleLength(periods, stage, fallbackDays)) : undefined;
}

/**
 * Whether `at` falls in a likely water-retention window: the days around a
 * logged period, or around the next expected one.
 */
export function isWaterDay(
  at: number,
  periods: readonly PeriodEntry[],
  stage?: MenopauseStage,
  fallbackDays?: number,
): boolean {
  if (stage === "menopause") return false;
  const day = new Date(at);
  const next = nextPeriodStart(periods, stage, fallbackDays);
  const around = [...starts(periods), ...(next ? [next] : [])];
  return around.some((start) => {
    const offset = differenceInCalendarDays(day, start);
    return offset >= -WATER_DAYS_BEFORE && offset <= WATER_DAYS_AFTER;
  });
}

/** Days of a cycle drawn as the period itself. */
export const PERIOD_DAYS = 5;

export type CyclePhase = {
  /** 1 on the first day of the period. */
  day: number;
  /** The usual cycle, in days. */
  length: number;
  /** Days until the next period is expected; negative when it is late. */
  daysLeft: number;
};

/** Where today is in the cycle. Undefined with nothing logged, after menopause, or when a log is clearly missing. */
export function cyclePhase(
  periods: readonly PeriodEntry[],
  now: number,
  stage?: MenopauseStage,
  fallbackDays?: number,
): CyclePhase | undefined {
  if (stage === "menopause") return undefined;
  const today = new Date(now);
  const last = starts(periods).filter((d) => differenceInCalendarDays(today, d) >= 0).at(-1);
  if (!last) return undefined;
  const length = cycleLength(periods, stage, fallbackDays);
  const day = differenceInCalendarDays(today, last) + 1;
  // More than a whole cycle late says nothing about today.
  if (day > length * 2) return undefined;
  return { day, length, daysLeft: length + 1 - day };
}

/** "Period likely in 5 days". */
export function cycleHeadline({ day, daysLeft }: CyclePhase): string {
  if (day <= PERIOD_DAYS) return "Your period";
  if (daysLeft > 1) return `Period likely in ${daysLeft} days`;
  if (daysLeft === 1) return "Period likely tomorrow";
  if (daysLeft === 0) return "Period likely today";
  return daysLeft === -1 ? "1 day later than usual" : `${-daysLeft} days later than usual`;
}

/** Why the scale may read high now; undefined on days it shouldn't. */
export function cycleWaterNote(phase: CyclePhase, unit: WeightUnit): string | undefined {
  if (phase.daysLeft >= 0 && phase.daysLeft <= WATER_DAYS_BEFORE) {
    return `Water weight often rises ${unit === "lbs" ? "2 to 4 lbs" : "1 to 2 kg"} this week. It is not fat; it goes in a few days.`;
  }
  if (phase.day <= WATER_DAYS_AFTER + 1) return "Water weight usually goes in the next few days. It is not fat.";
  return undefined;
}

/** True when quick period logging applies to this profile. */
export function canLogPeriod(data?: { sex?: string; menopauseStage?: MenopauseStage }): boolean {
  return data?.sex === "female" && data.menopauseStage !== "menopause";
}

/** The short value for a settings row: "Day 24", "On", "Off". */
export function cycleValue(log: CycleLog, now: number, stage?: MenopauseStage): string {
  if (stage === "menopause") return "Menopause";
  if (!log.enabled) return stage === "perimenopause" ? "Perimenopause" : "Off";
  const phase = cyclePhase(log.periods, now, stage, log.usualCycleDays);
  return phase ? `Day ${phase.day}` : "On";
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
 * When the log is worth showing a gynaecologist:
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

/** Standard luteal phase length used to estimate ovulation relative to the next expected period. */
const LUTEAL_DAYS = 14;

/**
 * Classifies a cycle day into menstrual, follicular, ovulation, or luteal phase.
 * Ovulation is estimated at `length - 14` days (clamped past the bleeding days).
 */
export function cycleSubPhase(phase: CyclePhase): CycleSubPhase {
  if (phase.day <= PERIOD_DAYS) return "menstrual";
  const ovulationDay = Math.max(PERIOD_DAYS + 3, phase.length - LUTEAL_DAYS);
  if (phase.day >= ovulationDay - 1 && phase.day <= ovulationDay + 1) return "ovulation";
  if (phase.day < ovulationDay - 1) return "follicular";
  return "luteal";
}

export type CycleTargetAdjustment = {
  subPhase: CycleSubPhase;
  kcalDelta: number;
  carbsDeltaG: number;
  fatDeltaG: number;
  proteinDeltaG: number;
  waterMlDelta: number;
  ironMgDelta: number;
};

const PHASE_DELTAS: Record<CycleSubPhase, Omit<CycleTargetAdjustment, "subPhase">> = {
  menstrual: { kcalDelta: 0, carbsDeltaG: 0, fatDeltaG: 0, proteinDeltaG: 0, waterMlDelta: 200, ironMgDelta: 3 },
  follicular: { kcalDelta: 0, carbsDeltaG: 0, fatDeltaG: 0, proteinDeltaG: 0, waterMlDelta: 0, ironMgDelta: 0 },
  ovulation: { kcalDelta: 0, carbsDeltaG: 0, fatDeltaG: 0, proteinDeltaG: 0, waterMlDelta: 100, ironMgDelta: 0 },
  luteal: { kcalDelta: 100, carbsDeltaG: 15, fatDeltaG: 4, proteinDeltaG: 0, waterMlDelta: 250, ironMgDelta: 0 },
};

/**
 * Conservative, evidence-based daily target deltas for the current cycle phase.
 * Returns undefined when tracking is off, post-menopausal, male, or pregnant/breastfeeding.
 */
export function cycleTargetAdjustment(
  phase: CyclePhase | undefined,
  person?: { sex?: string; menopauseStage?: MenopauseStage; maternity?: MaternityStage },
): CycleTargetAdjustment | undefined {
  if (!phase || !canLogPeriod(person) || person?.maternity) return undefined;
  const subPhase = cycleSubPhase(phase);
  return { subPhase, ...PHASE_DELTAS[subPhase] };
}

/** Convenience helper returning active phase target deltas for a timestamp from a CycleLog. */
export function cycleTargetAdjustmentForDay(
  log: CycleLog,
  atMs: number,
  person?: { sex?: string; menopauseStage?: MenopauseStage; maternity?: MaternityStage },
): CycleTargetAdjustment | undefined {
  if (!log.enabled || log.adjustTargetsByPhase === false || !canLogPeriod(person) || person?.maternity) {
    return undefined;
  }
  return cycleTargetAdjustment(cyclePhase(log.periods, atMs, person?.menopauseStage, log.usualCycleDays), person);
}
