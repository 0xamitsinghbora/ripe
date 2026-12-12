import type { NutritionProfileData, ProfileData } from "@/lib/db/types";
import type { MenopauseStage } from "@/shared/domain";
import { adaptationState, rampProteinTarget, type RampedProteinResult } from "@/shared/plans/adaptation";

export type ProteinInputs = {
  sex: NutritionProfileData["sex"];
  age: number;
  /** kg. */
  weight: number;
  /** Percent. */
  bodyFat: number;
  activityLevel: ProfileData["activityLevel"];
  /** Whether the user does resistance training, and how long they have. */
  liftingExperience: NutritionProfileData["liftingExperience"];
  goal: NutritionProfileData["goal"];
  /**
   * The plan builds muscle (a recomp or a gain), so it assumes strength
   * training from day one, whatever the user has done before.
   */
  buildsMuscle?: boolean;
  /** Pregnant or breastfeeding. */
  pregnant?: boolean;
  /** Women in perimenopause or menopause need higher protein to counter anabolic resistance (ISS-031). */
  menopauseStage?: MenopauseStage;
  /** Caps protein: damaged kidneys can't clear much of it. */
  kidneyDisease?: boolean;
  /** Epoch ms when the gradual protein/fibre adaptation ramp started. */
  adaptationStartedAt?: number;
  /** Clock reference for adaptation progress (defaults to `Date.now()` when `adaptationStartedAt` is set). */
  adaptationNow?: number;
  /** Minimum starting protein floor (g/day) when re-anchoring a ramp after a goal change. */
  adaptationBaselineProteinG?: number;
  /** Recent average daily protein (g) from logged meals so we never ramp below current habits. */
  recentAvgProteinG?: number;
};

/**
 * Body fat at which the per-kg guidelines below were measured, roughly: a
 * healthy adult. Fat tissue needs almost no protein, so someone carrying more
 * than this is fed for the weight they'd have at it (their lean mass plus
 * this much fat), not for every kilo on the scale.
 */
const REFERENCE_BODY_FAT = { male: 0.15, female: 0.25 } as const;

/**
 * g/kg of reference weight a day, by how the user moves (maintenance).
 * - Sedentary: ICMR-NIN 2020's RDA for Indian adults is 0.83 g/kg; a little above.
 * - Active without lifting: 1.0–1.3, rising with activity (endurance work needs more).
 * - Resistance training: muscle gain plateaus near 1.6 g/kg (Morton et al. 2018
 *   meta-analysis); trained lifters sit a little higher (ISSN 1.4–2.0).
 */
const BASE_G_PER_KG = {
  sedentary: 0.9,
  lightly_active: 1.0,
  moderately_active: 1.1,
  very_active: 1.3,
} as const;
const LIFTING_G_PER_KG = { none: 0, beginner: 1.6, intermediate: 1.7, advanced: 1.8 } as const;

/**
 * Extra in a calorie deficit, where protein keeps muscle and keeps you full:
 * lifters reach about 2.0–2.2 g/kg (ISSN), everyone else 1.4–1.8 (1.2–1.6 g/kg
 * of body weight keeps lean mass in a diet; this is per kg of reference weight,
 * which is lower for anyone carrying extra fat).
 * A surplus spares protein, so gaining needs no more than maintaining.
 */
const DEFICIT_EXTRA = { lifting: 0.4, other: 0.5 } as const;

/** Older adults need more to keep muscle (ESPEN, PROT-AGE: 1.0–1.2 g/kg, more if active). */
const AGE_FLOOR = [
  { from: 65, gPerKg: 1.2 },
  { from: 50, gPerKg: 1.0 },
] as const;
/** Teenagers are still growing. */
const TEEN_FLOOR = 1.0;
/** Pregnancy and breastfeeding: 1.1 g/kg (IOM; ICMR adds about 10–20 g a day in the later trimesters and while breastfeeding). */
const PREGNANCY_FLOOR = 1.1;
/** Perimenopause & menopause: higher baseline to protect lean muscle and bone mineral density (ISS-031). */
const MENOPAUSE_FLOOR = 1.2;
/**
 * Kidney disease not on dialysis: 0.8 g/kg (KDIGO 2020), whatever else would
 * raise it. Their doctor or dietitian may set it lower.
 */
const KIDNEY_MAX_G_PER_KG = 0.8;
/** Past this, more protein brings no measured benefit, only fuller, gassier meals. */
const MAX_G_PER_KG = 2.2;

/** The weight protein is dosed on: the user's, or less when they carry more fat than the guidelines assume. */
export function referenceWeight(sex: ProteinInputs["sex"], weight: number, bodyFat: number): number {
  const lean = weight * (1 - bodyFat / 100);
  return Math.min(weight, lean / (1 - REFERENCE_BODY_FAT[sex]));
}

/** g/kg of reference weight, before any calorie squeeze. */
export function proteinPerKg(p: Omit<ProteinInputs, "weight" | "bodyFat">): number {
  // A muscle-building plan starts lifting now: a desk job or no history
  // doesn't change what the new muscle is made of.
  const lifts = p.buildsMuscle === true || (p.liftingExperience !== "none" && p.activityLevel !== "sedentary");
  const level = p.liftingExperience === "none" ? "beginner" : p.liftingExperience;
  let perKg = Math.max(BASE_G_PER_KG[p.activityLevel], lifts ? LIFTING_G_PER_KG[level] : 0);
  if (p.goal === "lose" && !p.pregnant) perKg += lifts ? DEFICIT_EXTRA.lifting : DEFICIT_EXTRA.other;

  const ageFloor = AGE_FLOOR.find((f) => p.age >= f.from)?.gPerKg ?? (p.age < 18 ? TEEN_FLOOR : 0);
  const menopauseFloor = p.sex === "female" && p.menopauseStage ? MENOPAUSE_FLOOR : 0;
  perKg = Math.max(perKg, ageFloor, menopauseFloor, p.pregnant ? PREGNANCY_FLOOR : 0);
  return Math.min(perKg, p.kidneyDisease ? KIDNEY_MAX_G_PER_KG : MAX_G_PER_KG);
}

/**
 * Grams of protein a day along with adaptation ramp details (when
 * `adaptationStartedAt` is within the 3-week ramp window).
 */
export function computeProteinTargetDetail(p: ProteinInputs): RampedProteinResult {
  const refWeight = referenceWeight(p.sex, p.weight, p.bodyFat);
  const fullProtein = proteinPerKg(p) * refWeight;
  const state = adaptationState(p.adaptationStartedAt, p.adaptationNow);
  const floorFromHistory = Math.max(p.recentAvgProteinG ?? 0, p.adaptationBaselineProteinG ?? 0);
  return rampProteinTarget({
    targetProteinG: fullProtein,
    referenceWeightKg: refWeight,
    liftingExperience: p.liftingExperience,
    age: p.age,
    pregnant: p.pregnant,
    menopauseStage: p.menopauseStage,
    kidneyDisease: p.kidneyDisease,
    recentAvgProteinG: floorFromHistory > 0 ? floorFromHistory : undefined,
    state,
  });
}

/** Grams of protein a day. */
export default function computeProteinTarget(p: ProteinInputs): number {
  return computeProteinTargetDetail(p).proteinG;
}
