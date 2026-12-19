import { AppState } from "react-native";
import * as api from "../api/client";
import { ApiRequestError, isUnreachable } from "../api/errors";
import { isOnline, subscribeToOnline } from "../api/onlineStatus";
import { createMeal, deleteMeal, getMeal, replaceMealItems, updateMeal } from "../db/repositories/mealRepository";
import {
  enqueueTextMeal,
  getTextMealQueue,
  markTextMealTried,
  removeQueuedTextMeal,
} from "../db/repositories/textMealQueueRepository";
import type { MealType } from "@/shared/domain";
import logError from "../utils/logError";
import { personalContext } from "../food/personal";
import { recordLocalAiScan, refreshEntitlementFromServer } from "../pricing/entitlementStore";
import { retryMealPhoto } from "./analyzeMeal";
import { recordMealLoggedEvent } from "./trackMeal";
import { dueQueuedMeals, expiredQueuedMeals } from "./textMealQueue";

type DescriptionMealInput = {
  mealType?: MealType;
  description: string;
  /** Optional calorie override. When set, items are scaled so totals match. */
  calorieOverride?: number;
};

/** Rejected before parsing for a reason that retrying later won't fix by itself. */
const isRejected = (error: unknown) =>
  error instanceof ApiRequestError &&
  (error.code === "unauthorized" || error.code === "forbidden" || error.code === "rate_limited");

/** Asks the server to read the description and fills the meal in. Throws on failure. */
async function analyzeInto(mealId: string, input: DescriptionMealInput): Promise<void> {
  const result = await api.analyzeText(input.description, personalContext());
  recordLocalAiScan();
  void refreshEntitlementFromServer().catch(() => undefined);
  const mealItems = result.items;

  if (mealItems.length === 0) {
    updateMeal(mealId, { status: "error" });
    const missing = result.unmatched ?? [];
    throw new Error(
      missing.length > 0
        ? `Not in our food tables: ${missing.join(", ")}.`
        : "Could not identify any foods from the description."
    );
  }

  if (input.calorieOverride && input.calorieOverride > 0) {
    const totalCalories = mealItems.reduce((sum, item) => sum + (item.macrosPer100g.calories * item.grams) / 100, 0);
    if (totalCalories > 0) {
      const scale = input.calorieOverride / totalCalories;
      for (const item of mealItems) item.grams = Math.round(item.grams * scale);
    }
  }

  replaceMealItems(mealId, mealItems);
  updateMeal(mealId, { status: "done", name: result.name, unmatched: result.unmatched ?? [] });
}

/**
 * Logs a meal from a free-text description ("2 eggs and a slice of toast").
 * The server parses it and resolves each food against the Indian food tables
 * (IFCT, INDB), then USDA FDC.
 *
 * Offline (or timed out), the meal is kept as "pending" with the words as its
 * name and queued: `flushTextMealQueue` reads it once the app is back online.
 * Use `isQueuedTextMeal(id)` to tell the user it was saved for later.
 */
export async function logDescriptionMeal({
  discardOnFailure = false,
  ...input
}: DescriptionMealInput & {
  /** Leave no failed meal behind: for callers that keep the words to try again. */
  discardOnFailure?: boolean;
}): Promise<string> {
  const meal = createMeal({ status: "processing", name: "Meal", mealType: input.mealType });

  try {
    await analyzeInto(meal.id, input);
    recordMealLoggedEvent(meal.id, "description");
    return meal.id;
  } catch (error) {
    logError("logDescriptionMeal error", error);
    if (isUnreachable(error)) {
      updateMeal(meal.id, { status: "pending", name: input.description });
      enqueueTextMeal({ mealId: meal.id, ...input, queuedAt: Date.now(), attempts: 0 });
      return meal.id;
    }
    // Rejected before parsing: nothing usable to retry, so remove the placeholder row.
    if (discardOnFailure || isRejected(error)) deleteMeal(meal.id);
    else updateMeal(meal.id, { status: "error" });
    throw error;
  }
}

let flushing = false;

/**
 * Reads queued offline meals that are due. Safe to call often (app start,
 * returning to the app): runs one pass at a time and stops at the first
 * meal that still can't reach the server.
 */
export async function flushTextMealQueue({ isBackOnline = false } = {}): Promise<void> {
  if (flushing) return;
  flushing = true;
  const now = Date.now();
  try {
    const queue = getTextMealQueue();
    for (const entry of expiredQueuedMeals(queue, now)) {
      removeQueuedTextMeal(entry.mealId);
      if (getMeal(entry.mealId)) updateMeal(entry.mealId, { status: "error" });
    }
    for (const entry of dueQueuedMeals(queue, now, isBackOnline)) {
      // Deleted by the user while it waited.
      if (!getMeal(entry.mealId)) {
        removeQueuedTextMeal(entry.mealId);
        continue;
      }
      try {
        if (entry.isPhoto) {
          await retryMealPhoto(entry.mealId);
        } else {
          updateMeal(entry.mealId, { status: "processing" });
          await analyzeInto(entry.mealId, entry);
          recordMealLoggedEvent(entry.mealId, "description");
        }
        removeQueuedTextMeal(entry.mealId);
      } catch (error) {
        if (isUnreachable(error)) {
          updateMeal(entry.mealId, { status: "pending" });
          markTextMealTried(entry.mealId, now);
          return;
        }
        logError("flushTextMealQueue error", error);
        removeQueuedTextMeal(entry.mealId);
        // A photo has set its own status: failed, or gone when there's no food in it.
        if (!entry.isPhoto) updateMeal(entry.mealId, { status: "error" });
      }
    }
  } finally {
    flushing = false;
  }
}

const FLUSH_EVERY_MS = 60_000;

/** Retries queued offline meals at launch, on return to the app and each minute while open. */
export function startTextMealQueue(): () => void {
  const flush = (options?: { isBackOnline: boolean }) => {
    flushTextMealQueue(options).catch((error: unknown) => {
      logError("flushTextMealQueue", error);
    });
  };
  flush();
  const timer = setInterval(() => {
    if (AppState.currentState === "active") flush();
  }, FLUSH_EVERY_MS);
  const sub = AppState.addEventListener("change", (state) => {
    if (state === "active") flush();
  });
  const stopListening = subscribeToOnline(() => {
    if (isOnline()) flush({ isBackOnline: true });
  });
  return () => {
    clearInterval(timer);
    stopListening();
    sub.remove();
  };
}
