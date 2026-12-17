import type { PhysiqueArchetypeKey, ProfileData } from "@/shared/domain";
import { bmiBodyFat, clampBodyFat, navyBodyFat } from "@/lib/nutrition/estimateBodyFatPercentage";
import { inToM, mToIn } from "@/lib/units/conversions";
import getAge from "@/lib/utils/getAge";

export type MuscleLevel = "never" | "beginner" | "intermediate" | "advanced";
export type LookKey = NonNullable<ProfileData["look"]>["key"];

export const MUSCLE_LEVELS: MuscleLevel[] = ["never", "beginner", "intermediate", "advanced"];

/**
 * Muscle above a typical untrained body of the same build, kg per m² of height,
 * that each level carries.
 */
export const LEVEL_MUSCLE: Record<ProfileData["sex"], Record<MuscleLevel, number>> = {
  male: { never: 0, beginner: 0.15, intermediate: 1.4, advanced: 2.3 },
  female: { never: 0, beginner: 0.08, intermediate: 0.7, advanced: 1.2 },
};

/** Body fat each picture stands for, percent — aligned with PHYSIQUE_ARCHETYPES. */
const LOOK_BANDS: Record<ProfileData["sex"], Record<LookKey, [number, number]>> = {
  male: {
    ultra_lean: [5, 10],
    lean: [10, 15],
    fit: [15, 20],
    average: [20, 25],
    obese: [25, 35],
    severely_obese: [35, 60],
  },
  // About 8 points above the male bands (women carry more essential fat),
  // with the same widths.
  female: {
    ultra_lean: [13, 18],
    lean: [18, 23],
    fit: [23, 28],
    average: [28, 34],
    obese: [34, 42],
    severely_obese: [42, 60],
  },
};

const LOOK_KEYS: readonly PhysiqueArchetypeKey[] = ["ultra_lean", "lean", "fit", "average", "obese"];

/** The picture a body fat percentage belongs to. */
export function getLookForFat(sex: ProfileData["sex"], bodyFat: number): PhysiqueArchetypeKey {
  const bands = LOOK_BANDS[sex];
  return LOOK_KEYS.find((k) => bodyFat < bands[k][1]) ?? "severely_obese";
}

/**
 * Pictures that look alike at card size, leanest first. Two of one group are
 * never offered side by side: people couldn't tell them apart, so the pick said
 * nothing. Men: the two leanest share visible abs, the two heaviest the same
 * round belly. Women: lean and fit differ only in a slightly fuller face.
 */
const LOOK_GROUPS: Record<ProfileData["sex"], LookKey[][]> = {
  male: [["ultra_lean", "lean"], ["fit"], ["average"], ["obese", "severely_obese"]],
  female: [["ultra_lean"], ["lean", "fit"], ["average"], ["obese", "severely_obese"]],
};

function groupOf(sex: ProfileData["sex"], key: LookKey): LookKey[] {
  return LOOK_GROUPS[sex].find((group) => group.includes(key)) ?? [key];
}

/**
 * Body fat a picked picture stands for: its whole group, since the user
 * couldn't have told its pictures apart.
 */
export function getLookBand(sex: ProfileData["sex"], key: LookKey): [number, number] {
  const group = groupOf(sex, key);
  return [LOOK_BANDS[sex][group[0]][0], LOOK_BANDS[sex][group[group.length - 1]][1]];
}

/** How far a body fat is from a picture's band; 0 inside it. */
function distanceToBand(sex: ProfileData["sex"], key: LookKey, bodyFat: number): number {
  const [min, max] = LOOK_BANDS[sex][key];
  return Math.max(0, min - bodyFat, bodyFat - max);
}

const LOOK_MIN_OPTIONS = 2;
const LOOK_MAX_OPTIONS = 3;
const LOOK_BAND_MARGIN = 8;

/** Distance from `bodyFat` to a look-alike group's body fat band; 0 inside it. */
function groupDistance(sex: ProfileData["sex"], group: LookKey[], bodyFat: number): number {
  const min = LOOK_BANDS[sex][group[0]][0];
  const max = LOOK_BANDS[sex][group[group.length - 1]][1];
  return Math.max(0, min - bodyFat, bodyFat - max);
}

/**
 * The pictures to show: the 2–3 look-alike groups nearest the user's estimated
 * body fat (leanest first), so obviously irrelevant extremes stay hidden.
 * A previously picked picture keeps its group included and in place.
 */
export function getLookOptions(data: BodyFacts, selected?: LookKey): LookKey[] {
  const sex = data.sex ?? "male";
  const { bodyFat } = assessBody({ ...data, look: undefined });
  const candidates = LOOK_GROUPS[sex].map((group, index) => ({
    index,
    key:
      selected && group.includes(selected)
        ? selected
        : group.reduce((best, key) =>
            distanceToBand(sex, key, bodyFat) < distanceToBand(sex, best, bodyFat) ? key : best,
          ),
    distance: groupDistance(sex, group, bodyFat),
    isSelected: Boolean(selected && group.includes(selected)),
  }));

  const selectedEntry = candidates.find((c) => c.isSelected);
  const byProximity = [...candidates].sort((a, b) => a.distance - b.distance || a.index - b.index);
  const withinMargin = byProximity.filter((c) => c.distance <= LOOK_BAND_MARGIN);
  const targetCount = Math.min(LOOK_MAX_OPTIONS, Math.max(LOOK_MIN_OPTIONS, withinMargin.length));
  const picked = byProximity.slice(0, targetCount);

  if (selectedEntry && !picked.some((c) => c.index === selectedEntry.index)) {
    picked[picked.length - 1] = selectedEntry;
  }

  return picked.sort((a, b) => a.index - b.index).map((c) => c.key);
}

/**
 * Countries whose people carry more fat at the same BMI than the European
 * bodies BMI formulas were fitted on (WHO expert consultation, 2004;
 * Deurenberg 2002). WHO lowers Asian BMI cut-offs by about 2.5, which is about
 * 3 points of body fat.
 */
const SOUTH_ASIA = new Set(["IN", "PK", "BD", "LK", "NP", "BT", "MV"]);
const SOUTH_ASIAN_FAT = 3;

/** Trouser labels run small, and trousers sit below the belly. Inches. */
const TROUSER_EXTRA_IN = 1.5;
/** The waist formula is for adults. */
const WAIST_MIN_AGE = 18;

/**
 * Relative Fat Mass (Woolcott & Bergman, 2018) from a trouser size: needs only
 * height and waist, and tells fat from muscle where BMI can't.
 */
function trouserBodyFat(sex: ProfileData["sex"], height: number, size: number): number {
  const waist = inToM(size + TROUSER_EXTRA_IN);
  return 64 - (20 * height) / waist + (sex === "female" ? 12 : 0);
}

/**
 * The trouser size that says nothing new: the one whose estimate matches what
 * height and weight already suggest. The waist step starts its wheel here, so
 * tapping Next without turning it leaves the body-fat estimate where it was.
 */
export function neutralTrouserSize(data: BodyFacts): number {
  const sex = data.sex ?? "male";
  const { bodyFat } = assessBody({ ...data, sex, trouser: undefined, look: undefined });
  const waist = (20 * data.height) / (64 + (sex === "female" ? 12 : 0) - bodyFat);
  return Math.round(mToIn(waist) - TROUSER_EXTRA_IN);
}

// Years of lifting are self-reported, so they count for only part of the muscle
// they usually bring.
const TRAINING_TRUST = 0.7;
// How much a picture pulls the estimate.
// Lifters most: BMI tells least about them.
const LOOK_WEIGHT = { tape: 0.35, waist: 0.5, bmi: 0.7, bmiLifter: 0.85 };
// How much a trouser size pulls the BMI estimate. Lifters most, for the same reason.
// Brands label the same waist differently, so it never decides alone.
const WAIST_WEIGHT = { untrained: 0.5, lifter: 0.65 };
// Share of a weight change that is fat.
const FAT_SHARE = 0.75;
// Half-width of the range, percentage points.
const SPREAD = { tape: 3, waistLook: 3.5, look: 4, waist: 4.5, bmi: 6 };
// A picture goes stale once weight has moved this much.
const LOOK_WEIGHT_CHANGE = 0.05;
// Most of the way to a level counts as that level.
const LEVEL_SHARE = 0.85;

export type BodyFacts = Pick<
  ProfileData,
  "birthDate" | "height" | "weight" | "resistanceTrainingExperience" | "neck" | "waist" | "hip" | "look" | "tapeWeight" | "trouser" | "country"
> & { sex?: ProfileData["sex"] };

export type BodyAssessment = {
  age: number;
  /** Best estimate, percent. */
  bodyFat: number;
  low: number;
  high: number;
  source: "tape" | "waist" | "look" | "bmi";
  /** Muscle on the body today, judged from the body rather than from years of lifting. */
  muscle: MuscleLevel;
  /** Muscle above an untrained body, kg/m² of height. */
  extraMuscle: number;
  /** New or never-lifted lifters build muscle faster. */
  isNewLifter: boolean;
};

/**
 * Push-ups in a row that mark each band, per sex: [10, 25, 40] means 0–9,
 * 10–24, 25–39 and 40+. Fat makes push-ups harder, so a heavy body reads as
 * less trained: the safe side.
 */
export const PUSHUP_BANDS: Record<ProfileData["sex"], [number, number, number]> = {
  male: [10, 25, 40],
  female: [3, 10, 20],
};

/** Maps a push-up band to resistance-training experience. */
export function experienceFromPushups(
  band: NonNullable<ProfileData["pushups"]>,
): NonNullable<ProfileData["resistanceTrainingExperience"]> {
  return (["none", "beginner", "intermediate", "advanced"] as const)[band];
}

export function getExperience(experience?: string): MuscleLevel {
  if (experience === "none" || experience === "never") return "never";
  if (experience === "advanced" || experience === "intermediate") return experience;
  return "beginner";
}

/** The picture the user picked, while it still describes them. */
export function getCurrentLook(data: BodyFacts): LookKey | undefined {
  const { look, weight } = data;
  if (!look || Math.abs(weight - look.weight) > look.weight * LOOK_WEIGHT_CHANGE) return undefined;
  return look.key;
}

/** The trouser size the user gave, while it still describes them. */
export function getCurrentTrouser(data: BodyFacts): number | undefined {
  const { trouser, weight } = data;
  if (!trouser || Math.abs(weight - trouser.weight) > trouser.weight * LOOK_WEIGHT_CHANGE) return undefined;
  return trouser.size;
}

/** What the body is made of today, from whatever the user has told us. */
export default function assessBody(data: BodyFacts): BodyAssessment {
  const { weight, height } = data;
  const sex = data.sex ?? "male";
  const age = getAge(new Date(data.birthDate));
  const bmi = weight / (height * height);
  const levels = LEVEL_MUSCLE[sex];
  const experience = getExperience(data.resistanceTrainingExperience);

  // BMI takes muscle for fat, so remove what training usually adds.
  const typical =
    bmiBodyFat({ weight, height, age, sex }) +
    (data.country && SOUTH_ASIA.has(data.country) ? SOUTH_ASIAN_FAT : 0);
  const trained = typical - (100 * levels[experience] * TRAINING_TRUST) / bmi;
  const isNewLifter = experience === "never" || experience === "beginner";
  // A trouser size tells fat from muscle; BMI can't.
  const trouser = age >= WAIST_MIN_AGE ? getCurrentTrouser(data) : undefined;
  const fromWaist =
    trouser === undefined
      ? undefined
      : trained +
        (trouserBodyFat(sex, height, trouser) - trained) *
          (isNewLifter ? WAIST_WEIGHT.untrained : WAIST_WEIGHT.lifter);
  const measured = navyBodyFat({ sex, height, weight, age, neck: data.neck, waist: data.waist, hip: data.hip });
  // Weight changed since the tape came out: most of the change is fat.
  const tapeWeight = data.tapeWeight ?? weight;
  const tape =
    measured === undefined
      ? undefined
      : ((measured / 100) * tapeWeight + (weight - tapeWeight) * FAT_SHARE) / weight * 100;
  const base = clampBodyFat(tape ?? fromWaist ?? trained);
  const hasWaist = tape === undefined && fromWaist !== undefined;

  let bodyFat = base;
  let spread = tape !== undefined ? SPREAD.tape : hasWaist ? SPREAD.waist : SPREAD.bmi;
  const look = getCurrentLook(data);
  if (look) {
    // A picture covers a band: inside it, it agrees; outside, it pulls.
    const [min, max] = getLookBand(sex, look);
    const lookWeight =
      tape !== undefined
        ? LOOK_WEIGHT.tape
        : hasWaist
          ? LOOK_WEIGHT.waist
          : isNewLifter
            ? LOOK_WEIGHT.bmi
            : LOOK_WEIGHT.bmiLifter;
    const pull = Math.max(min, Math.min(max, base)) - base;
    bodyFat = clampBodyFat(base + pull * lookWeight);
    spread =
      (tape !== undefined ? SPREAD.tape : hasWaist ? SPREAD.waistLook : SPREAD.look) +
      Math.abs(pull) * 0.3;
  }

  // Leaner than an untrained body this heavy means more muscle. One body can't
  // be told from another that closely, so stay near what training explains.
  const nextLevel = MUSCLE_LEVELS[Math.min(MUSCLE_LEVELS.indexOf(experience) + 1, MUSCLE_LEVELS.length - 1)];
  const extraMuscle = Math.max(
    0,
    Math.min(levels[nextLevel], ((typical - bodyFat) / 100) * bmi),
  );
  const muscle: MuscleLevel =
    extraMuscle >= levels.advanced * LEVEL_SHARE
      ? "advanced"
      : extraMuscle >= levels.intermediate * LEVEL_SHARE
        ? "intermediate"
        : experience === "never" && extraMuscle < levels.intermediate * LEVEL_SHARE
          ? "never"
          : "beginner";

  return {
    age,
    bodyFat,
    low: clampBodyFat(bodyFat - spread),
    high: clampBodyFat(bodyFat + spread),
    source: tape !== undefined ? "tape" : hasWaist ? "waist" : look ? "look" : "bmi",
    muscle,
    extraMuscle,
    isNewLifter,
  };
}
