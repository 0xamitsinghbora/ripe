/**
 * Gradual nutrition adaptation schedule for the first three weeks of a plan.
 *
 * Suddenly jumping from a typical baseline intake to high protein, high fibre,
 * or concentrated prebiotics commonly causes bloating, gas, cramping, nausea,
 * or constipation. Stepping these targets up over 3 weeks (reaching full
 * targets in Week 4 / Day 21+) lets digestion and satiety adjust comfortably
 * while keeping total calories on plan.
 */

import type { MenopauseStage } from "../domain";

const DAY_MS = 24 * 60 * 60 * 1000;

export const ADAPTATION_WEEK_DAYS = 7;
export const ADAPTATION_RAMP_WEEKS = 3;
export const ADAPTATION_TOTAL_DAYS = ADAPTATION_WEEK_DAYS * ADAPTATION_RAMP_WEEKS;

/** 1..3 are the ramp-up weeks; 4 means adaptation is complete (100% of target). */
export type AdaptationWeek = 1 | 2 | 3 | 4;

export type AdaptationState = {
  week: AdaptationWeek;
  /** Whole days elapsed since adaptation started (capped at `ADAPTATION_TOTAL_DAYS` when unset). */
  day: number;
  /** Share of the jump from baseline to full target: 0.35 -> 0.65 -> 0.85 -> 1.0. */
  progress: number;
  isRamping: boolean;
};

const WEEK_PROGRESS: Record<AdaptationWeek, number> = {
  1: 0.35,
  2: 0.65,
  3: 0.85,
  4: 1,
};

/** Adaptation state for an explicit week number (1..4). */
export function adaptationStateForWeek(week: AdaptationWeek, day?: number): AdaptationState {
  const defaultDay = (week - 1) * ADAPTATION_WEEK_DAYS;
  return {
    week,
    day: day ?? defaultDay,
    progress: WEEK_PROGRESS[week],
    isRamping: week < 4,
  };
}

/**
 * Current adaptation state from `startedAt` vs `now`.
 * When `startedAt` is omitted (legacy profiles or unit tests without a start
 * date), returns Week 4 (fully adapted) so full targets apply unchanged.
 */
export function adaptationState(startedAt?: number, now = Date.now()): AdaptationState {
  if (startedAt === undefined || !Number.isFinite(startedAt)) {
    return adaptationStateForWeek(4, ADAPTATION_TOTAL_DAYS);
  }
  const day = Math.max(0, Math.floor((now - startedAt) / DAY_MS));
  const week: AdaptationWeek =
    day < ADAPTATION_WEEK_DAYS
      ? 1
      : day < ADAPTATION_WEEK_DAYS * 2
        ? 2
        : day < ADAPTATION_TOTAL_DAYS
          ? 3
          : 4;
  return adaptationStateForWeek(week, day);
}

// --- Protein ----------------------------------------------------------------

/**
 * Assumed habitual baseline protein (g/kg of reference weight) before starting
 * a higher-protein plan. Untrained/beginner users typically sit near ~0.95 g/kg
 * (just above ICMR-NIN's 0.83 g/kg RDA), while trained lifters already eat more.
 */
const BASELINE_PROTEIN_G_PER_KG = {
  none: 0.95,
  beginner: 0.95,
  intermediate: 1.25,
  advanced: 1.45,
} as const;

/** Minimum baseline per kg for groups with higher essential protein needs. */
const PROTECTED_BASELINE_MIN_G_PER_KG = 1.0;

export type RampProteinParams = {
  targetProteinG: number;
  referenceWeightKg: number;
  liftingExperience?: "none" | "beginner" | "intermediate" | "advanced";
  age?: number;
  pregnant?: boolean;
  menopauseStage?: MenopauseStage;
  kidneyDisease?: boolean;
  /** Measured recent average daily protein (g) from food logs, so we never ramp down below current habits. */
  recentAvgProteinG?: number;
  state: AdaptationState;
};

export type RampedProteinResult = {
  proteinG: number;
  fullProteinG: number;
  baselineProteinG: number;
  isRamping: boolean;
};

/**
 * Gradually ramps protein from the user's baseline up to `targetProteinG` over
 * Weeks 1–3. Never ramps downward (if `target <= baseline`, e.g. sedentary
 * maintenance or kidney-disease cap, returns `targetProteinG` immediately).
 */
export function rampProteinTarget(params: RampProteinParams): RampedProteinResult {
  const { targetProteinG, referenceWeightKg, state } = params;
  if (!state.isRamping || params.kidneyDisease) {
    return {
      proteinG: targetProteinG,
      fullProteinG: targetProteinG,
      baselineProteinG: targetProteinG,
      isRamping: false,
    };
  }

  let basePerKg: number = BASELINE_PROTEIN_G_PER_KG[params.liftingExperience ?? "beginner"];
  if (
    params.pregnant ||
    params.menopauseStage !== undefined ||
    (params.age !== undefined && params.age >= 65)
  ) {
    basePerKg = Math.max(basePerKg, PROTECTED_BASELINE_MIN_G_PER_KG);
  }

  const formulaBaseline = basePerKg * referenceWeightKg;
  const recent =
    params.recentAvgProteinG !== undefined && Number.isFinite(params.recentAvgProteinG) && params.recentAvgProteinG > 0
      ? params.recentAvgProteinG
      : 0;
  const baselineProteinG = Math.max(formulaBaseline, recent);

  // Skip ramping when there's no meaningful jump (< 3 g).
  if (targetProteinG <= baselineProteinG + 3) {
    return {
      proteinG: targetProteinG,
      fullProteinG: targetProteinG,
      baselineProteinG: targetProteinG,
      isRamping: false,
    };
  }

  const proteinG = baselineProteinG + (targetProteinG - baselineProteinG) * state.progress;
  return {
    proteinG,
    fullProteinG: targetProteinG,
    baselineProteinG,
    isRamping: true,
  };
}

// --- Fibre & Prebiotics -----------------------------------------------------

/** Typical unadapted baseline fibre density (g per 1,000 kcal; ~16 g on 2,000 kcal). */
export const BASELINE_FIBER_PER_1000_KCAL = 8;
/** Typical unadapted baseline prebiotic (inulin + FOS + GOS) intake (g/day). */
export const BASELINE_PREBIOTIC_G = 1.5;

const FIBER_SOLVER_MAX_RATIO_BY_WEEK: Record<AdaptationWeek, number> = {
  1: 1.5,
  2: 1.65,
  3: 1.85,
  4: 2,
};

const FIBER_PLENTY_BY_WEEK: Record<AdaptationWeek, number> = {
  1: 1.15,
  2: 1.3,
  3: 1.45,
  4: 1.6,
};

/** Fibre target density (g per 1,000 kcal) for the current adaptation week. */
export function rampedFiberPer1000Kcal(
  targetPer1000Kcal: number,
  state: AdaptationState,
  recentFiberPer1000Kcal?: number,
): number {
  if (!state.isRamping) return targetPer1000Kcal;
  const recent =
    recentFiberPer1000Kcal !== undefined && Number.isFinite(recentFiberPer1000Kcal) && recentFiberPer1000Kcal > 0
      ? recentFiberPer1000Kcal
      : BASELINE_FIBER_PER_1000_KCAL;
  const baseline = Math.max(BASELINE_FIBER_PER_1000_KCAL, Math.min(targetPer1000Kcal, recent));
  return baseline + (targetPer1000Kcal - baseline) * state.progress;
}

/**
 * Daily fibre band (min and max grams) for validation and display: the minimum
 * ramps gently from baseline (~8 g/1000 kcal) over 3 weeks while the hard
 * upper tolerance stays at twice the full target so naturally fibrous plant-only
 * diets remain feasible.
 */
export function rampedFiberBand(
  kcal: number,
  targetPer1000Kcal: number,
  state: AdaptationState,
  recentFiberPer1000Kcal?: number,
): { min: number; max: number } {
  const minPer1000 = rampedFiberPer1000Kcal(targetPer1000Kcal, state, recentFiberPer1000Kcal);
  const min = (minPer1000 * kcal) / 1000;
  const fullMax = ((targetPer1000Kcal * kcal) / 1000) * 2;
  return {
    min,
    max: Math.max(fullMax, min * 2),
  };
}

/**
 * Tighter fibre band used inside the portion solver so early ramp weeks steer
 * portions away from high-fibre spikes whenever the cuisine's foods allow it.
 */
export function rampedFiberSolverBand(
  kcal: number,
  targetPer1000Kcal: number,
  state: AdaptationState,
  recentFiberPer1000Kcal?: number,
): { min: number; max: number } {
  const { min, max: fullMax } = rampedFiberBand(kcal, targetPer1000Kcal, state, recentFiberPer1000Kcal);
  return {
    min,
    max: Math.min(fullMax, min * FIBER_SOLVER_MAX_RATIO_BY_WEEK[state.week]),
  };
}

/** Share of fibre target past which extra fibre scores against a food in meal selection. */
export function rampedFiberPlentyRatio(state: AdaptationState): number {
  return FIBER_PLENTY_BY_WEEK[state.week];
}

/** Daily prebiotic (inulin + FOS + GOS) target in grams, stepped up gently over 3 weeks. */
export function rampedPrebioticMinG(fullMinG: number, state: AdaptationState): number {
  if (!state.isRamping) return fullMinG;
  const baseline = Math.min(fullMinG, BASELINE_PREBIOTIC_G);
  return Math.round((baseline + (fullMinG - baseline) * state.progress) * 10) / 10;
}

// --- Single-meal protein pacing ---------------------------------------------

const MEAL_SPREAD_BY_WEEK: Record<AdaptationWeek, { spread: number; freeG: number }> = {
  1: { spread: 0.7, freeG: 28 },
  2: { spread: 0.6, freeG: 32 },
  3: { spread: 0.5, freeG: 35 },
  4: { spread: 0.5, freeG: 35 },
};

/**
 * How evenly protein is distributed across meals and snacks, and the per-meal
 * cap before slack applies. Tighter in Weeks 1–2 to avoid large single-meal
 * protein boluses that trigger GI discomfort.
 */
export function rampedMealProteinSpread(state: AdaptationState): { spread: number; freeG: number } {
  return MEAL_SPREAD_BY_WEEK[state.week];
}
