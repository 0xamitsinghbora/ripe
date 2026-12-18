import { useCallback, useEffect, useState } from "react";
import { getFamilyPrep } from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";
import { openAuthSheet } from "@/lib/auth/authModalBus";
import logError from "@/lib/utils/logError";
import { familyShoppingList, type FamilyPrepMealGroup } from "@/shared/family";
import { pushFamilyUpdates } from "./familySync";
import { FAMILY_SIGN_IN_REASON } from "./useFamilyAction";

export type FamilyPrepState =
  | { status: "loading" }
  | { status: "ready"; meals: FamilyPrepMealGroup[] }
  | { status: "error"; message: string };

const OFFLINE_MESSAGE = "Couldn't load the family's plans. Check your connection and try again.";

function failure(error: unknown): string {
  if (error instanceof ApiRequestError && error.code === "unauthorized") {
    openAuthSheet({ reason: FAMILY_SIGN_IN_REASON });
    return "Sign in to see the family's plans.";
  }
  if (error instanceof ApiRequestError && !error.isTransient) return error.message;
  logError("familyPrep", error);
  return OFFLINE_MESSAGE;
}

/**
 * Sends this phone's own plan first (so the cook's meals are on the list too),
 * then loads one day's combined prep list.
 */
async function loadDay(day: string): Promise<FamilyPrepMealGroup[]> {
  await pushFamilyUpdates().catch((error: unknown) => {
    logError("familyPrep push", error);
  });
  return (await getFamilyPrep(day)).meals;
}

/** `enabled`: false outside a family, so nothing is fetched. */
export function useFamilyPrep(day: string, enabled: boolean): { state: FamilyPrepState; reload: () => void } {
  const [state, setState] = useState<FamilyPrepState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    setState({ status: "loading" });
    loadDay(day)
      .then((meals) => {
        if (live) setState({ status: "ready", meals });
      })
      .catch((error: unknown) => {
        if (live) setState({ status: "error", message: failure(error) });
      });
    return () => {
      live = false;
    };
  }, [day, attempt, enabled]);

  const reload = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  return { state, reload };
}

/** The shopping list for several days, each food once. Throws the message to show. */
export async function loadFamilyShopping(days: readonly string[]): Promise<{ name: string; totalGrams: number }[]> {
  try {
    const lists = await Promise.all(days.map((day) => getFamilyPrep(day)));
    return familyShoppingList(lists.map((l) => l.meals));
  } catch (error) {
    throw new Error(failure(error));
  }
}
