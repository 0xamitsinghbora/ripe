import { formatNumber } from "@/shared/math";

type Counts = { meals: number; weighIns: number; workouts: number; hasPlans: boolean; photos: number; inFamily: boolean };

const count = (n: number, one: string, many: string) => `${formatNumber(n)} ${n === 1 ? one : many}`;

/** What deleting the account takes away, one line each; nothing the user doesn't have. */
export function deletionList({ meals, weighIns, workouts, hasPlans, photos, inFamily }: Counts): string[] {
  const trained =
    workouts > 0
      ? `${count(workouts, "workout", "workouts")}${hasPlans ? " and your plans" : ""}`
      : hasPlans
        ? "Your plans"
        : undefined;
  return [
    meals > 0 ? count(meals, "logged meal", "logged meals") : undefined,
    weighIns > 0 ? count(weighIns, "weigh-in", "weigh-ins") : undefined,
    trained,
    photos > 0 ? "Your progress photos on this phone" : undefined,
    "Your profile, targets and settings",
    inFamily ? "You'll leave your family" : undefined,
  ].filter((line) => line !== undefined);
}

/** The word that unlocks the delete button, typed exactly. */
export const DELETE_WORD = "DELETE";

export function isDeleteConfirmed(typed: string): boolean {
  return typed.trim() === DELETE_WORD;
}
