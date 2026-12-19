import { useMemo } from "react";
import { useProfile } from "@/lib/db/hooks";
import getAge from "@/lib/utils/getAge";
import { starterWorkout } from "@/shared/planning/starterWorkout";
import { dayRoutine } from "./dayRoutine";
import type { WorkoutRoutine } from "./sessionTypes";

export const STARTER_ROUTINE_ID = "starter-20";
/** From this age the starter has no jumping, as the plans do. */
const LOW_IMPACT_AGE = 60;

/** The 20-minute session with no equipment, fitted to the user's joints and strength. */
export default function useStarterRoutine(): WorkoutRoutine {
  const data = useProfile().data;
  const injuries = data?.injuries;
  const canPushUp = (data?.pushups ?? 0) >= 1;
  const lowImpact = data?.birthDate !== undefined && getAge(new Date(data.birthDate)) >= LOW_IMPACT_AGE;
  return useMemo(
    () => dayRoutine(starterWorkout({ injuries, canPushUp, lowImpact }), STARTER_ROUTINE_ID),
    [injuries, canPushUp, lowImpact],
  );
}
