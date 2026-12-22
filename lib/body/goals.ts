import {
  getLookForFat,
  LEVEL_MUSCLE,
  MUSCLE_LEVELS,
  type BodyAssessment,
  type MuscleLevel,
} from "@/shared/body/assessBody";
import type { MaternityStage, ProfileData } from "@/shared/domain";

type Sex = ProfileData["sex"];

export type GoalKey = NonNullable<ProfileData["goalOption"]>;

export type GoalOption = {
  key: GoalKey;
  bodyFat: number;
  /** Which body to draw. */
  muscle: MuscleLevel;
  /** Muscle above an untrained body to end with, kg/m² of height. */
  extraMuscle: number;
};

export const ADULT_AGE = 18;
const HEALTHY_BMI_MAX = 25;

/**
 * Body fat targets by goal tier, percent: the target for young adults,
 * and the top of the band that later ages ease up to.
 * Severely obese / obese are never offered as goals.
 */
const FIT_FAT: Record<Sex, [number, number]> = { male: [17.5, 19.9], female: [24, 25.9] };
const LEAN_FAT: Record<Sex, [number, number]> = { male: [12.5, 14.9], female: [21, 21.9] };
const ULTRA_LEAN_FAT: Record<Sex, [number, number]> = { male: [8.5, 9.8], female: [18.5, 19.8] };
const EASE_FROM_AGE = 30;
const EASE_YEARS = 35;

/** Muscle past the top level, for people already there, kg/m². */
const BEYOND_ADVANCED = 0.5;
/** Two goals closer than this in muscle are the same goal, kg/m². */
const SAME_MUSCLE = 0.2;

function easeWithAge([young, old]: [number, number], age: number) {
  const share = Math.max(0, Math.min(1, (age - EASE_FROM_AGE) / EASE_YEARS));
  return young + (old - young) * share;
}

/**
 * Plain choices that each cover fat and muscle. One that would come out the
 * same as an earlier one is left out.
 */
export function getGoalOptions(params: {
  sex: Sex;
  bmi: number;
  body: BodyAssessment;
  minBodyFat: number;
  /** Pregnant or breastfeeding: keeping their weight is the only goal. */
  maternity?: MaternityStage;
}): GoalOption[] {
  const { sex, bmi, body, minBodyFat, maternity } = params;
  const { age, bodyFat, muscle, extraMuscle } = body;
  const levels = LEVEL_MUSCLE[sex];
  const stay: GoalOption = { key: "stay", bodyFat, muscle, extraMuscle };
  if (maternity) return [stay];
  const build = (level: MuscleLevel) => ({
    muscle: MUSCLE_LEVELS[Math.max(MUSCLE_LEVELS.indexOf(level), MUSCLE_LEVELS.indexOf(muscle))],
    extraMuscle: muscle === level ? extraMuscle : Math.max(extraMuscle, levels[level]),
  });

  // Growing bodies: never fat loss, and no bulking on top of excess weight.
  if (age < ADULT_AGE) {
    if (bmi >= HEALTHY_BMI_MAX || (muscle !== "never" && muscle !== "beginner")) return [stay];
    return [stay, { key: "toned", bodyFat, ...build("intermediate") }];
  }

  const toFat = (target: number) => Math.max(minBodyFat, Math.min(bodyFat, target));
  const fit = toFat(easeWithAge(FIT_FAT[sex], age));
  const lean = toFat(easeWithAge(LEAN_FAT[sex], age));
  const ultraLean = toFat(easeWithAge(ULTRA_LEAN_FAT[sex], age));
  const look = getLookForFat(sex, bodyFat);
  const candidates: GoalOption[] = [
    stay,
    { key: "slim", bodyFat: look === "fit" || look === "lean" || look === "ultra_lean" ? lean : fit, muscle, extraMuscle },
    { key: "toned", bodyFat: lean, ...build("intermediate") },
    {
      key: "muscular",
      bodyFat: fit,
      muscle: "advanced",
      extraMuscle:
        muscle === "advanced" ? extraMuscle + BEYOND_ADVANCED : levels.advanced,
    },
    ...(getLookForFat(sex, ultraLean) === "ultra_lean"
      ? [{ key: "ultra_lean" as const, bodyFat: ultraLean, ...build("intermediate") }]
      : []),
  ];
  const kept: GoalOption[] = [];
  for (const option of candidates) {
    const isRepeat = kept.some(
      (k) =>
        getLookForFat(sex, k.bodyFat) === getLookForFat(sex, option.bodyFat) &&
        Math.abs(k.extraMuscle - option.extraMuscle) < SAME_MUSCLE,
    );
    if (!isRepeat) kept.push(option);
  }
  return kept;
}

/** The goal most people with this body would do best on. */
export function getRecommendedGoal(params: {
  sex: Sex;
  body: BodyAssessment;
  isUnderweight: boolean;
  options: GoalOption[];
}): GoalKey {
  const { sex, body, isUnderweight, options } = params;
  const look = getLookForFat(sex, body.bodyFat);
  const canBuild = body.muscle === "never" || body.muscle === "beginner";
  let wanted: GoalKey[] = [];
  if (isUnderweight) wanted = ["toned", "muscular"];
  else if (body.age < ADULT_AGE) wanted = [];
  else if (look === "severely_obese" || look === "obese") wanted = ["slim"];
  else if (look === "average") wanted = canBuild ? ["toned", "slim"] : ["slim"];
  else if (canBuild) wanted = ["toned"];
  return wanted.find((key) => options.some((o) => o.key === key)) ?? "stay";
}
