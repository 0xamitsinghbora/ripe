import { LEVEL_MUSCLE, type BodyAssessment } from "@/lib/body/assessBody";
import type { ProfileData } from "@/lib/db/types";
import { kcalPerKg } from "./computeCalorieTarget";
import { computeEnergy, type NutritionInputs } from "./computeNutritionTargets";

/**
 * Turns the body picked on the digital twin into a plan: what changes, how
 * fast, and the nutrition goal behind it.
 */

type Sex = ProfileData["sex"];

export type TwinPlan = "lose" | "maintain" | "gain" | "recomp";

export type Pace = "slow" | "standard" | "fast";

/** One stretch of a plan, with a single way of eating. */
export type Phase = {
  plan: Exclude<TwinPlan, "maintain">;
  fromWeight: number;
  targetWeight: number;
  /** Undefined when the calories never get there. */
  weeks: number | undefined;
  goal: ProfileData["goal"];
  weeklyRateKg: number;
};

/** `goal` and `weeklyRateKg` are for the first phase; the rest is the whole plan. */
export type Projection = {
  plan: TwinPlan;
  goal: ProfileData["goal"];
  targetWeight: number;
  /** Body fat on arrival, percent. */
  targetBodyFat: number;
  muscleKg: number;
  /** Fat change, kg; negative is fat lost. */
  fatKg: number;
  /**
   * Time to get there on the calories the app hands out; 0 when maintaining,
   * undefined when those calories never get there.
   */
  weeks: number | undefined;
  weeklyRateKg: number;
  /** In order; empty when maintaining. */
  phases: Phase[];
};

/** Below this is underweight; building plans always end above it. */
export const UNDERWEIGHT_BMI = 18.5;
const HEALTHY_BMI_FLOOR = 18.6;

// Lean gain: total weight per month as a share of body weight. Beginners grow
// fastest; going quicker than this mostly adds fat.
const GAIN_PACE = { fast: 0.015, slow: 0.0075, late: 0.00375 };
// Building while losing fat is slower: weeks for the first level of muscle, for
// the next, and for a same-sized step past the top level.
const RECOMP_WEEKS = { fast: 40, slow: 52, late: 104 };
// With this much fat to lose (percentage points), losing it first and building
// after works better than both at once. New lifters can do both for longer.
const CUT_FIRST = { newLifter: 8, trained: 3 };
// Fat that comes with each kg of muscle when building after a cut.
const BUILD_FAT_SHARE = 0.5;
// A cut goes at most this far under the goal to leave room for that fat.
const CUT_BELOW_GOAL = 2;
const PACE_FACTOR: Record<Pace, number> = { slow: 0.5, standard: 1, fast: 1.5 };
// Share of body weight per week no cut goes past.
const MAX_LOSS_SHARE = 0.01;
// Fat-free mass people rarely pass without drugs (kg/m²), easing down with age.
const FFMI_CEILING = { male: 25, female: 21 };
const CEILING_DROP_PER_YEAR = 0.04;
// Less than this isn't worth planning for.
const MIN_MUSCLE_KG = 0.5;
// A lean gain stops adding fat here.
const FAT_CEILING = { male: 19.5, female: 25.8 };
const WEEKS_PER_MONTH = 4.345;

const round1 = (v: number) => Math.round(v * 10) / 10;
const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** Fat-free mass index, kg/m². */
export function computeFfmi(weight: number, bodyFat: number, height: number) {
  return (weight * (1 - bodyFat / 100)) / (height * height);
}

/**
 * The lowest body fat a goal may reach. Never goes under a healthy floor or a
 * BMI of 18.5 (nor above today's value, for people already there).
 */
export function getMinBodyFat(sex: Sex, weight: number, height: number, bodyFat: number): number {
  const lean = weight * (1 - bodyFat / 100);
  const bmiFloor = (1 - lean / (UNDERWEIGHT_BMI * height * height)) * 100;
  return Math.min(bodyFat, Math.max(sex === "male" ? 8 : 17, bmiFloor));
}

/** Muscle (kg) still to build, split by how fast it comes. */
function getMuscleStages(
  sex: Sex,
  height: number,
  leanNow: number,
  body: BodyAssessment,
  goalExtraMuscle: number,
) {
  const h2 = height * height;
  const levels = LEVEL_MUSCLE[sex];
  const ceiling = FFMI_CEILING[sex] - Math.max(0, body.age - 40) * CEILING_DROP_PER_YEAR;
  const total = Math.min((goalExtraMuscle - body.extraMuscle) * h2, ceiling * h2 - leanNow);
  if (total < MIN_MUSCLE_KG) return { fast: 0, slow: 0, late: 0 };
  const below = (level: number) => Math.min(total, Math.max(0, level - body.extraMuscle) * h2);
  // Only new lifters get the quick first stage.
  const fast = body.isNewLifter ? below(levels.intermediate) : 0;
  const untilTop = below(levels.advanced);
  return { fast, slow: untilTop - fast, late: total - untilTop };
}

/** Weeks past which a plan counts as out of reach. */
const MAX_WEEKS = 520;

/**
 * Lives the plan week by week on the real calorie target, floors included,
 * refreshing it as weight changes.
 */
export function simulateWeeks(inputs: NutritionInputs, targetWeight: number): number | undefined {
  const total = targetWeight - inputs.weight;
  let weight = inputs.weight;
  for (let week = 1; week <= MAX_WEEKS; week++) {
    const { maintenance, target } = computeEnergy({ ...inputs, weight });
    const change = ((target - maintenance) * 7) / kcalPerKg;
    if (change * total <= 0) return undefined;
    weight += change;
    // Close enough: don't add a week for a rounding crumb.
    if ((targetWeight - weight) * Math.sign(total) < 0.05) return week;
  }
  return undefined;
}

export function projectBody(params: {
  sex: Sex;
  height: number;
  weight: number;
  body: BodyAssessment;
  /** Body fat the goal aims for, before any lean-gain fat. */
  goalBodyFat: number;
  /** Muscle above an untrained body to end with, kg/m² of height. */
  goalExtraMuscle: number;
  /** The rest of the person; weight, goal and pace come from the plan. */
  inputs: Omit<NutritionInputs, "weight" | "goal" | "weightChangeRate">;
  /** How fast to lose fat. */
  pace?: Pace;
}): Projection {
  const { sex, height, weight, body, goalBodyFat, goalExtraMuscle, inputs, pace } = params;
  const { bodyFat } = body;
  const h2 = height * height;
  const fatNow = (weight * bodyFat) / 100;
  const leanNow = weight - fatNow;
  const stages = getMuscleStages(sex, height, leanNow, body, goalExtraMuscle);
  const muscle = stages.fast + stages.slow + stages.late;
  const isUnderweight = weight / h2 < UNDERWEIGHT_BMI;
  const fatToLose = bodyFat - goalBodyFat;

  const makePhase = (
    plan: Phase["plan"],
    goal: ProfileData["goal"],
    fromWeight: number,
    targetWeight: number,
    weeklyRateKg: number,
    minWeeks = 0,
  ): Phase => {
    const weeks =
      goal === "maintain"
        ? 0
        : simulateWeeks(
            { ...inputs, weight: fromWeight, goal, weightChangeRate: weeklyRateKg },
            targetWeight,
          );
    return {
      plan,
      goal,
      fromWeight,
      targetWeight,
      weeklyRateKg,
      weeks: weeks === undefined ? undefined : Math.max(minWeeks, weeks),
    };
  };
  const finish = (
    plan: TwinPlan,
    phases: Phase[],
    targetBodyFat: number,
    muscleKg: number,
    fatKg: number,
  ): Projection => ({
    plan,
    phases,
    targetBodyFat,
    muscleKg,
    fatKg,
    goal: phases[0]?.goal ?? "maintain",
    weeklyRateKg: phases[0]?.weeklyRateKg ?? 0,
    targetWeight: phases.at(-1)?.targetWeight ?? weight,
    weeks: phases.some((p) => p.weeks === undefined)
      ? undefined
      : phases.reduce((sum, p) => sum + (p.weeks ?? 0), 0),
  });

  if (muscle === 0 && fatToLose < 0.5) return finish("maintain", [], bodyFat, 0, 0);

  // Little fat to lose: eat in a small surplus and let some fat come along.
  // Holding body fat still would slow the muscle right down.
  if (muscle > 0 && (isUnderweight || fatToLose < 2)) {
    const ceiling = Math.max(bodyFat, FAT_CEILING[sex]) / 100;
    const room = Math.max(0, (ceiling * (leanNow + muscle)) / (1 - ceiling) - fatNow);
    const needed = HEALTHY_BMI_FLOOR * h2 - weight;
    const laterMuscle = stages.slow + stages.late;
    // Far below a healthy weight, reach that first; later levels come on top.
    const total = Math.max(muscle + Math.min(muscle, room), needed + 2 * laterMuscle);
    const muscleKg = Math.max(muscle, total * 0.4);
    const fatKg = total - muscleKg;
    // Regaining a healthy weight goes at the beginner pace.
    const share = Math.min(2, total / muscle);
    const slowKg = share * stages.slow;
    const lateKg = share * stages.late;
    const months =
      (total - slowKg - lateKg) / (weight * GAIN_PACE.fast) +
      slowKg / (weight * GAIN_PACE.slow) +
      lateKg / (weight * GAIN_PACE.late);
    const rate = round3(total / (months * WEEKS_PER_MONTH));
    const phase = makePhase("gain", "gain", weight, round1(weight + total), rate);
    return finish("gain", [phase], ((fatNow + fatKg) / (weight + total)) * 100, muscleKg, fatKg);
  }

  const lossRate = round3(
    Math.min(weight * MAX_LOSS_SHARE, Math.min(0.5, weight * 0.007) * PACE_FACTOR[pace ?? "standard"]),
  );

  // Plenty of fat to lose: cut first, then build.
  const cutFirst = fatToLose >= (body.isNewLifter ? CUT_FIRST.newLifter : CUT_FIRST.trained);
  if (muscle > 0 && cutFirst) {
    const buildFat = muscle * BUILD_FAT_SHARE;
    const goalFat = ((leanNow + muscle) * goalBodyFat) / (100 - goalBodyFat);
    const lowest = Math.max(
      getMinBodyFat(sex, weight, height, bodyFat),
      goalBodyFat - CUT_BELOW_GOAL,
    );
    const cutFat = Math.max(goalFat - buildFat, (leanNow * lowest) / (100 - lowest));
    const cutWeight = round1(leanNow + cutFat);
    const endWeight = round1(cutWeight + muscle + buildFat);
    // Muscle comes at the same speed as in a plain gain, with less fat.
    const months =
      (2 * stages.fast) / (cutWeight * GAIN_PACE.fast) +
      (2 * stages.slow) / (cutWeight * GAIN_PACE.slow) +
      (2 * stages.late) / (cutWeight * GAIN_PACE.late);
    const rate = round3((endWeight - cutWeight) / (months * WEEKS_PER_MONTH));
    const endFat = cutFat + buildFat;
    return finish(
      "recomp",
      [
        makePhase("lose", "lose", weight, cutWeight, lossRate),
        makePhase("gain", "gain", cutWeight, endWeight, rate),
      ],
      (endFat / (leanNow + muscle + endFat)) * 100,
      muscle,
      endFat - fatNow,
    );
  }

  const targetWeight = round1((leanNow + muscle) / (1 - goalBodyFat / 100));
  const fatKg = targetWeight - leanNow - muscle - fatNow;
  if (muscle === 0) {
    return finish("lose", [makePhase("lose", "lose", weight, targetWeight, lossRate)], goalBodyFat, 0, fatKg);
  }

  // Both at once: muscle sets the pace, unless there is more fat than it leaves
  // time for.
  const levels = LEVEL_MUSCLE[sex];
  const upperStep = (levels.advanced - levels.intermediate) * h2;
  const muscleWeeks = Math.ceil(
    (stages.fast / (levels.intermediate * h2)) * RECOMP_WEEKS.fast +
      (stages.slow / upperStep) * RECOMP_WEEKS.slow +
      (stages.late / upperStep) * RECOMP_WEEKS.late,
  );
  const delta = targetWeight - weight;
  const goal = delta <= -1 ? "lose" : delta >= 1 ? "gain" : "maintain";
  const rate =
    goal === "maintain"
      ? 0
      : round3(Math.abs(delta) / Math.max(muscleWeeks, Math.abs(fatKg) / Math.min(0.5, weight * 0.007)));
  const phase = makePhase("recomp", goal, weight, targetWeight, rate, muscleWeeks);
  return finish("recomp", [phase], goalBodyFat, muscle, fatKg);
}
