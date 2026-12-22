import type { ImageSourcePropType } from "react-native";
import assessBody from "@/shared/body/assessBody";
import { getTwinAsset } from "@/lib/body/avatars";
import { getGoalOptions } from "@/lib/body/goals";
import { getMinBodyFat } from "@/shared/nutrition/bodyProjection";
import { maternityOf, type ProfileData } from "@/shared/domain";

type Person = Pick<ProfileData, "sex" | "weight" | "height" | "phases" | "goalBodyFat" | "goalExtraMuscle" | "targetBodyFat" | "maternity"> &
  Parameters<typeof assessBody>[0];

/** The user's character today, and at the goal they picked. */
export function bodyPictures(data: Person): { now: ImageSourcePropType; goal: ImageSourcePropType } {
  const body = assessBody(data);
  const { sex, weight, height } = data;
  const square = height * height;
  const goalWeight = data.phases?.at(-1)?.targetWeight ?? weight;
  // The option behind the saved goal: an untouched recommendation has no key.
  const goalMuscle =
    getGoalOptions({
      sex,
      bmi: weight / square,
      body,
      minBodyFat: getMinBodyFat(sex, weight, height, body.bodyFat),
      maternity: maternityOf(data),
    }).find((option) => option.extraMuscle === data.goalExtraMuscle && option.bodyFat === data.goalBodyFat)?.muscle ??
    body.muscle;
  return {
    now: getTwinAsset(sex, body.bodyFat, body.muscle, weight / square),
    goal: getTwinAsset(sex, data.targetBodyFat ?? body.bodyFat, goalMuscle, goalWeight / square),
  };
}
