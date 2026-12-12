import assessBody, { getCurrentLook } from "@/lib/body/assessBody";
import { ADULT_AGE } from "@/lib/body/goals";
import { isProtected } from "@/lib/body/safety";
import type { Profile, ProfileData } from "@/lib/db/types";
import { getLossRate, getMinBodyFat, projectBody, UNDERWEIGHT_BMI } from "@/lib/nutrition/bodyProjection";
import buildNutritionInputs from "@/lib/nutrition/buildNutritionInputs";
import computeNutritionTargets from "@/lib/nutrition/computeNutritionTargets";
import { syncJourney } from "@/lib/nutrition/checkpoints";

/**
 * A scale can't tell fat from muscle, so a goal weight can be off. These put it
 * right when the user says more about their body: a picture, or a tape.
 */

type Notice = NonNullable<Profile["planNotice"]>;

/** Body fat over the goal, in points, before more fat loss is added. */
const TOLERANCE = 3;
/** One answer moves the goal weight at most this share. */
const MAX_MORE_SHARE = 0.05;
/** How often a plan may be extended. */
const MAX_EXTENSIONS = 2;
/** Kept just above underweight. */
const MIN_BMI = UNDERWEIGHT_BMI + 0.1;

const round1 = (v: number) => Math.round(v * 10) / 10;

/** A finished step left more fat than planned: lose a little more first. */
function extendCut(data: ProfileData, now: number): ProfileData {
  const { weight, height, targetBodyFat } = data;
  const { age, bodyFat } = assessBody(data);
  const extensions = data.extensions ?? 0;
  if (
    isProtected(data) ||
    age < ADULT_AGE ||
    targetBodyFat === undefined ||
    bodyFat <= targetBodyFat + TOLERANCE ||
    extensions >= MAX_EXTENSIONS
  ) {
    return data;
  }
  const ideal = (weight * (1 - bodyFat / 100)) / (1 - targetBodyFat / 100);
  const target = round1(
    Math.max(ideal, weight * (1 - MAX_MORE_SHARE), MIN_BMI * height * height),
  );
  const shift = target - weight;
  if (shift > -1) return data;
  const weeklyRateKg = Math.min(
    data.pace === "fast" ? 1.5 : 0.5,
    getLossRate(weight, data.pace, { sex: data.sex, bodyFat }),
  );
  return {
    ...data,
    goal: "lose",
    weightChangeRate: weeklyRateKg,
    targetWeight: round1((data.phases?.length ? data.targetWeight : weight) + shift),
    phases: [
      {
        plan: "lose",
        goal: "lose",
        targetWeight: target,
        weeklyRateKg,
        weeks: Math.ceil(-shift / weeklyRateKg),
      },
      ...(data.phases ?? []).map((p) => ({ ...p, targetWeight: round1(p.targetWeight + shift) })),
    ],
    phaseStartedAt: now,
    adaptationStartedAt: data.adaptationStartedAt ?? data.phaseStartedAt,
    goalReachedAt: undefined,
    extensions: extensions + 1,
  };
}

/** The same goal body, planned again from a better idea of today's. */
export function planAgain(data: ProfileData, now: number): ProfileData {
  const body = assessBody(data);
  const { sex, weight, height, goalBodyFat, goalExtraMuscle } = data;
  if (
    isProtected(data) ||
    body.age < ADULT_AGE ||
    !data.phases?.length ||
    goalBodyFat === undefined ||
    goalExtraMuscle === undefined
  ) {
    return data;
  }
  const plan = projectBody({
    sex,
    height,
    weight,
    body,
    goalBodyFat: Math.max(
      getMinBodyFat(sex, weight, height, body.bodyFat),
      Math.min(body.bodyFat, goalBodyFat),
    ),
    goalExtraMuscle: Math.max(body.extraMuscle, goalExtraMuscle),
    inputs: buildNutritionInputs(data),
    pace: data.pace,
  });
  return {
    ...data,
    goal: plan.goal,
    targetWeight: plan.targetWeight,
    targetBodyFat: plan.plan === "maintain" ? undefined : plan.targetBodyFat,
    weightChangeRate: plan.weeklyRateKg,
    phases: plan.phases.map((p) => ({
      plan: p.plan,
      goal: p.goal,
      targetWeight: p.targetWeight,
      weeklyRateKg: p.weeklyRateKg,
      weeks: p.weeks,
    })),
    phaseStartedAt: now,
    adaptationStartedAt: data.adaptationStartedAt ?? data.phaseStartedAt,
    // Better numbers may show the goal body is already there.
    goalReachedAt: plan.plan === "maintain" ? now : undefined,
  };
}

function toUpdate(
  profile: Profile,
  before: ProfileData,
  replanned: ProfileData,
  extended: boolean,
  now: number,
) {
  // A new goal weight rebuilds the checkpoints ahead; those reached stay.
  const after = { ...replanned, journey: syncJourney(before, replanned, now) };
  const targets = computeNutritionTargets(buildNutritionInputs(after, now));
  const changed =
    before.targetWeight !== after.targetWeight || targets.calories !== profile.targets.calories;
  const notice: Notice | undefined = changed
    ? {
        kind: extended ? "extended" : after.goalReachedAt === undefined ? "update" : "goal",
        weight: after.weight,
        fromKcal: profile.targets.calories,
        toKcal: targets.calories,
        isMeasured: false,
        goalWeight: after.phases?.at(0)?.targetWeight ?? after.targetWeight,
      }
    : undefined;
  return { data: after, targets, notice };
}

/** After the picture asked for at the end of a step. */
export function updateFromLook(profile: Profile, data: ProfileData, now: number) {
  const answered = { ...data, asksLook: undefined };
  const after = extendCut(answered, now);
  return toUpdate(profile, data, after, after !== answered, now);
}

/** After a tape measurement. */
export function updateFromTape(profile: Profile, data: ProfileData, now: number) {
  // Later on, muscle gained on the way makes planning from scratch unreliable.
  const isFirstStep = !data.stepsDone && data.goalReachedAt === undefined;
  const after = isFirstStep ? planAgain(data, now) : extendCut(data, now);
  return toUpdate(profile, data, after, !isFirstStep && after !== data, now);
}

/** The picture and the formula disagree a lot: a tape would settle it. */
export function wouldTapeHelp(data: ProfileData): boolean {
  if (isProtected(data)) return false;
  if (data.waist !== undefined || getCurrentLook(data) === undefined) return false;
  const withPicture = assessBody(data).bodyFat;
  const without = assessBody({ ...data, look: undefined }).bodyFat;
  return Math.abs(withPicture - without) >= 4;
}
