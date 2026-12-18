import { AppState } from "react-native";
import { addDays } from "date-fns";
import { getFamily, putFamilyPrep, putFamilyStatus } from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";
import { getWeighIns } from "@/lib/db/repositories/bodyweightRepository";
import { getActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { getAllMeals, getMealsBetween } from "@/lib/db/repositories/mealRepository";
import { getProfile } from "@/lib/db/repositories/profileRepository";
import { dayKey, planDayFor } from "@/lib/mealPlan/planDay";
import { getDailyHydration, getHydrationTarget } from "@/lib/nutrition/hydration";
import { getStreak, isLogged, wakingDayEnd, wakingDayStart } from "@/lib/progress/streaks";
import { readJson, storage, useStoredJson, writeJson } from "@/lib/storage/mmkv";
import logError from "@/lib/utils/logError";
import { dayOf } from "@/shared/math";
import { dayRollover } from "@/shared/domain";
import type { Family } from "@/shared/family";
import { memberStatus, prepMeals } from "./familyStatus";
import { skippedDaySet } from "@/lib/plans/pauseActions";

/** The family as last fetched; null when not in one. */
export const FAMILY_KEY = "family";
const PUSHED_AT_KEY = "family_pushed_at";
/** Updates go out at most this often. */
const PUSH_EVERY_MS = 15 * 60_000;
/** Days of planned meals the cook sees ahead. */
const PREP_DAYS = 3;

export function useFamily(): Family | null {
  return useStoredJson<Family | null>(FAMILY_KEY, null)[0];
}

/** Stores a family the server returned (or null after leaving). */
export function saveFamily(family: Family | null): void {
  writeJson(FAMILY_KEY, family);
  if (!family) storage.delete(PUSHED_AT_KEY);
}

export async function refreshFamily(): Promise<Family | null> {
  const { family } = await getFamily();
  saveFamily(family);
  return family;
}

/** Sends today's status and the next days' planned meals. Skipped outside a family. */
export async function pushFamilyUpdates(now = Date.now(), force = false): Promise<void> {
  if (!readJson<Family | null>(FAMILY_KEY, null)) return;
  if (!force && now - readJson<number>(PUSHED_AT_KEY, 0) < PUSH_EVERY_MS) return;

  const profile = getProfile();
  const rollover = dayRollover(profile.data);
  const today = dayOf(now, rollover);
  const meals = getMealsBetween(wakingDayStart(today, rollover), wakingDayEnd(today, rollover)).filter(isLogged);
  const workouts = readJson<{ startTime: number }[]>("workout_history", []);
  const weight = getWeighIns().at(-1)?.kg;
  const day = dayKey(new Date(today));

  await putFamilyStatus({
    status: memberStatus({
      day,
      meals,
      targets: profile.targets,
      waterMl: getDailyHydration(day).totalMl,
      waterTargetMl: getHydrationTarget(weight, profile.data?.sex),
      workoutDone: workouts.some((w) => dayOf(w.startTime, rollover) === today),
      streakDays: getStreak(getAllMeals(), now, rollover, skippedDaySet(now)).current,
    }),
  });

  const plan = getActiveMealPlan();
  if (plan) {
    const days = Array.from({ length: PREP_DAYS }, (_, i) => addDays(new Date(today), i));
    await putFamilyPrep({ meals: prepMeals(days.map((d) => ({ day: dayKey(d), meals: planDayFor(plan, d).meals }))) });
  }
  writeJson(PUSHED_AT_KEY, now);
}

/** Refreshes the family and pushes updates at launch and whenever the app comes back. */
export function startFamilySync(): () => void {
  const run = () => {
    if (!readJson<Family | null>(FAMILY_KEY, null)) return;
    refreshFamily()
      .then(() => pushFamilyUpdates())
      .catch((error: unknown) => {
        // Signed out elsewhere: the family belongs to that account.
        if (error instanceof ApiRequestError && error.code === "unauthorized") saveFamily(null);
        else logError("familySync", error);
      });
  };
  run();
  const sub = AppState.addEventListener("change", (state) => {
    if (state === "active") run();
  });
  return () => {
    sub.remove();
  };
}
