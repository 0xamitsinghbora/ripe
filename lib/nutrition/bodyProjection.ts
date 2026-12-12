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
export const PACES: Pace[] = ["slow", "standard", "fast"];

/** One stretch of a plan, with a single way of eating. */
export type Phase = {
  plan: Exclude<TwinPlan, "maintain">;
  fromWeight: number;
  targetWeight: number;
  /** Undefined when the calories never get there. */
  weeks: number | undefined;
  goal: ProfileData["goal"];
  /** For the start; an "All in" cut steps it down as body fat drops. */
  weeklyRateKg: number;
  /** A calorie floor or the deficit cap keeps it slower than planned. */
  isHeldBack?: boolean;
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
/**
 * A woman new to lifting at a normal weight builds and loses together from
 * the start, near maintenance: a cut first would take a 54 kg body to 49 kg
 * on ~1,250 kcal before any building (ISS-029, IN-04B).
 */
const NORMAL_BMI_MAX = 25;
// New lifters cut only until this much is left above the goal (percentage
// points), then build and lose the rest together. Cutting all the way and
// building back took them to a BMI near 19 and was slower than a recomp.
const NEW_LIFTER_RECOMP_FAT = 6;
// Share of the beginner muscle a new lifter builds per cut week, against a
// recomp week. Untrained bodies carrying fat grow almost as well in a deficit
// as at maintenance, so the cut counts toward the quick first stage.
const CUT_MUSCLE_CREDIT = 0.9;
// That growth in a deficit leans on fat stores: only cut weeks spent above
// this body fat count toward it. Without the limit, a deeper cut (Ultra Lean)
// earned back nearly every extra week as muscle credit and showed the same
// timeline as Toned (ISS-009).
const CUT_CREDIT_FAT: Record<"male" | "female", number> = { male: 18, female: 26 };
// Fat that comes with each kg of muscle when building after a cut.
const BUILD_FAT_SHARE = 0.5;
// A cut goes at most this far under the goal to leave room for that fat.
const CUT_BELOW_GOAL = 2;
// Share of body weight lost per week at each effort level. All inside the
// 0.5–1% that keeps muscle; "fast" is the top of that range.
const LOSS_SHARE: Record<Pace, number> = { slow: 0.005, standard: 0.007, fast: 0.01 };
// How much faster muscle comes with more effort: training 5–6 days with
// progressive overload, protein hit daily and sleep in order, against a relaxed
// 2–3 days. Muscle can't be rushed far, so the spread is narrow.
const MUSCLE_PACE: Record<Pace, number> = { slow: 0.8, standard: 1, fast: 1.25 };

// "All in" may go past 1% while there is a lot of fat to lose: big fat stores
// cover a bigger deficit without costing muscle (obesity programmes run at
// 1–1.5% early on). Body fat bands, percent, set near the Indian obesity
// cut-offs: [very high, high], and the weekly share for each.
const HIGH_FAT: Record<Sex, [number, number]> = { male: [30, 25], female: [40, 35] };
const HIGH_FAT_SHARE: [number, number] = [0.015, 0.0125];

/** Share of body weight to lose per week at this effort and body fat. */
export function getLossShare(pace: Pace, body?: { sex: Sex; bodyFat: number }): number {
  if (pace !== "fast" || body === undefined) return LOSS_SHARE[pace];
  const [veryHigh, high] = HIGH_FAT[body.sex];
  if (body.bodyFat >= veryHigh) return HIGH_FAT_SHARE[0];
  if (body.bodyFat >= high) return HIGH_FAT_SHARE[1];
  return LOSS_SHARE.fast;
}

/** Weekly loss, kg, for a cut at this effort. */
export function getLossRate(
  weight: number,
  pace: Pace = "standard",
  body?: { sex: Sex; bodyFat: number },
): number {
  return round3(Math.min(MAX_WEEKLY_LOSS_KG, weight * getLossShare(pace, body)));
}
/** The calorie target never plans more loss than this (see computeCalorieTarget). */
const MAX_WEEKLY_LOSS_KG = 1.5;

/**
 * The weekly loss at each weight on the way down an "All in" cut: it steps
 * down as body fat leaves the high bands. Lean mass is held through the cut.
 * Other efforts keep one rate, so they get no stepping.
 */
export function lossRateAlong(
  pace: Pace,
  sex: Sex,
  fromWeight: number,
  bodyFat: number,
): ((weight: number) => number) | undefined {
  if (pace !== "fast") return undefined;
  const lean = fromWeight * (1 - bodyFat / 100);
  return (weight) =>
    getLossRate(fromWeight, pace, { sex, bodyFat: Math.max(0, (1 - lean / weight) * 100) });
}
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
export function simulateWeeks(
  inputs: NutritionInputs,
  targetWeight: number,
  rateAt?: (weight: number) => number,
): number | undefined {
  return simulatePlan(inputs, targetWeight, rateAt).weeks;
}

/** A week counts as held back when it moves less than this share of the plan. */
const SHORTFALL = 0.95;

/**
 * `simulateWeeks`, plus how many weeks a calorie floor or the deficit cap held
 * below the planned rate. `rateAt` gives the planned rate at each weight, for
 * cuts whose rate steps down on the way.
 */
function simulatePlan(
  inputs: NutritionInputs,
  targetWeight: number,
  rateAt?: (weight: number) => number,
): { weeks: number | undefined; heldWeeks: number } {
  const total = targetWeight - inputs.weight;
  let weight = inputs.weight;
  let heldWeeks = 0;
  for (let week = 1; week <= MAX_WEEKS; week++) {
    const weightChangeRate = rateAt ? rateAt(weight) : inputs.weightChangeRate;
    const { maintenance, target } = computeEnergy({ ...inputs, weight, weightChangeRate });
    const change = ((target - maintenance) * 7) / kcalPerKg;
    if (change * total <= 0) return { weeks: undefined, heldWeeks: week };
    if (Math.abs(change) < weightChangeRate * SHORTFALL) heldWeeks++;
    weight += change;
    // Close enough: don't add a week for a rounding crumb.
    if ((targetWeight - weight) * Math.sign(total) < 0.05) return { weeks: week, heldWeeks };
  }
  return { weeks: undefined, heldWeeks: MAX_WEEKS };
}

/**
 * A calorie floor holds some cut below its planned rate: food can't safely go
 * lower, so only burning more would make it faster.
 */
export function isSlowedByFloor(projection: Projection): boolean {
  return projection.phases.some((p) => p.goal === "lose" && (p.weeks === undefined || p.isHeldBack));
}

type ActivityLevel = ProfileData["activityLevel"];
const ACTIVITY_LEVELS: ActivityLevel[] = ["sedentary", "lightly_active", "moderately_active", "very_active"];
/** Less gain than this isn't worth asking someone to exercise more for. */
const MIN_WEEKS_SAVED = 2;

/**
 * When a floor holds the plan back, the smallest step up in activity that
 * frees it (or, if none does, the one that helps most), with the plan's new
 * length. Undefined when nothing is held back or moving more wouldn't help.
 */
export function findActivityBoost(
  current: ActivityLevel,
  project: (level: ActivityLevel) => Projection,
): { level: ActivityLevel; weeks: number } | undefined {
  const now = project(current);
  if (!isSlowedByFloor(now)) return undefined;
  let best: { level: ActivityLevel; weeks: number } | undefined;
  for (const level of ACTIVITY_LEVELS.slice(ACTIVITY_LEVELS.indexOf(current) + 1)) {
    const plan = project(level);
    if (plan.weeks === undefined) continue;
    if (now.weeks !== undefined && plan.weeks > now.weeks - MIN_WEEKS_SAVED) continue;
    if (!best || plan.weeks < best.weeks) best = { level, weeks: plan.weeks };
    if (!isSlowedByFloor(plan)) break;
  }
  return best;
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
  /** Effort the user signed up for: sets how fast fat goes and muscle comes. */
  pace?: Pace;
}): Projection {
  const { sex, height, weight, body, goalBodyFat, goalExtraMuscle, inputs } = params;
  const pace = params.pace ?? "standard";
  const muscleSpeed = MUSCLE_PACE[pace];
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
    // Cuts all start from today's body, so today's body fat sets the steps.
    const rateAt = plan === "lose" ? lossRateAlong(pace, sex, fromWeight, bodyFat) : undefined;
    const { weeks, heldWeeks } =
      goal === "maintain"
        ? { weeks: 0, heldWeeks: 0 }
        : simulatePlan(
            { ...inputs, weight: fromWeight, goal, weightChangeRate: weeklyRateKg },
            targetWeight,
            rateAt,
          );
    return {
      plan,
      goal,
      fromWeight,
      targetWeight,
      weeklyRateKg,
      weeks: weeks === undefined ? undefined : Math.max(minWeeks, weeks),
      isHeldBack: weeks === undefined || heldWeeks >= Math.max(2, weeks * 0.1),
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
    // Up to 60% of a regain may be fat, but never past the lean-gain ceiling:
    // a very thin, tall body regaining 15+ kg would otherwise end with a belly.
    // The rest is lean tissue.
    const fatCap = Math.max(0, ceiling * (weight + total) - fatNow);
    const fatKg = Math.min(total - Math.max(muscle, total * 0.4), fatCap);
    const muscleKg = total - fatKg;
    // Regaining a healthy weight goes at the beginner pace.
    const share = Math.min(2, total / muscle);
    const slowKg = share * stages.slow;
    const lateKg = share * stages.late;
    const months =
      ((total - slowKg - lateKg) / (weight * GAIN_PACE.fast) +
        slowKg / (weight * GAIN_PACE.slow) +
        lateKg / (weight * GAIN_PACE.late)) /
      muscleSpeed;
    const rate = round3(total / (months * WEEKS_PER_MONTH));
    const phase = makePhase("gain", "gain", weight, round1(weight + total), rate);
    return finish("gain", [phase], ((fatNow + fatKg) / (weight + total)) * 100, muscleKg, fatKg);
  }

  // A share of body weight, not a flat 0.5 kg cap, which held heavier people
  // to a slower share than lighter ones.
  const lossRate = getLossRate(weight, pace, { sex, bodyFat });

  const targetWeight = round1((leanNow + muscle) / (1 - goalBodyFat / 100));
  const fatKg = targetWeight - leanNow - muscle - fatNow;

  // Both at once: muscle sets the pace, unless there is more fat than it leaves
  // time for. `cutWeeks` of lifting through a cut already built part of the
  // beginner muscle.
  const recompPhase = (fromWeight: number, fatToLoseKg: number, cutWeeks = 0) => {
    const levels = LEVEL_MUSCLE[sex];
    const upperStep = (levels.advanced - levels.intermediate) * h2;
    const fastWeeks = Math.max(
      0,
      ((stages.fast / (levels.intermediate * h2)) * RECOMP_WEEKS.fast) / muscleSpeed -
        cutWeeks * CUT_MUSCLE_CREDIT,
    );
    const muscleWeeks = Math.ceil(
      fastWeeks +
        ((stages.slow / upperStep) * RECOMP_WEEKS.slow +
          (stages.late / upperStep) * RECOMP_WEEKS.late) /
          muscleSpeed,
    );
    const delta = targetWeight - fromWeight;
    const goal = delta <= -1 ? "lose" : delta >= 1 ? "gain" : "maintain";
    const rate =
      goal === "maintain"
        ? 0
        : round3(
            Math.abs(delta) /
              Math.max(muscleWeeks, Math.abs(fatToLoseKg) / (fromWeight * LOSS_SHARE[pace])),
          );
    return makePhase("recomp", goal, fromWeight, targetWeight, rate, muscleWeeks);
  };

  const isNormalWeightWoman = sex === "female" && body.isNewLifter && weight / h2 < NORMAL_BMI_MAX;
  const cutFirst =
    !isNormalWeightWoman && fatToLose >= (body.isNewLifter ? CUT_FIRST.newLifter : CUT_FIRST.trained);

  // New lifters with plenty of fat to lose: a shorter cut, then a recomp.
  if (muscle > 0 && cutFirst && body.isNewLifter) {
    const cutBodyFat = goalBodyFat + NEW_LIFTER_RECOMP_FAT;
    const cutWeight = round1(leanNow / (1 - cutBodyFat / 100));
    const cutFat = (leanNow * cutBodyFat) / (100 - cutBodyFat);
    const goalFat = targetWeight - leanNow - muscle;
    const cut = makePhase("lose", "lose", weight, cutWeight, lossRate);
    // Share of the cut spent above the credit line (fat comes off about evenly).
    const creditFat = CUT_CREDIT_FAT[sex];
    const creditShare =
      cutBodyFat >= creditFat || bodyFat <= cutBodyFat
        ? 1
        : Math.max(0, Math.min(1, (bodyFat - creditFat) / (bodyFat - cutBodyFat)));
    return finish(
      "recomp",
      [cut, recompPhase(cutWeight, cutFat - goalFat, (cut.weeks ?? 0) * creditShare)],
      goalBodyFat,
      muscle,
      fatKg,
    );
  }

  // Trained lifters with plenty of fat to lose: cut first, then build.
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
      ((2 * stages.fast) / (cutWeight * GAIN_PACE.fast) +
        (2 * stages.slow) / (cutWeight * GAIN_PACE.slow) +
        (2 * stages.late) / (cutWeight * GAIN_PACE.late)) /
      muscleSpeed;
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

  if (muscle === 0) {
    return finish("lose", [makePhase("lose", "lose", weight, targetWeight, lossRate)], goalBodyFat, 0, fatKg);
  }

  return finish("recomp", [recompPhase(weight, fatKg)], goalBodyFat, muscle, fatKg);
}
