import * as Notifications from "expo-notifications";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";
import { copyMeal } from "@/lib/db/repositories/foodShortcutsRepository";
import { deleteMeal } from "@/lib/db/repositories/mealRepository";
import { getProfile } from "@/lib/db/repositories/profileRepository";
import { currentSlot } from "@/lib/meal/mealLogged";
import { MEAL_TYPE_OPTIONS, mealTypeLabel } from "@/lib/meal/mealTypes";
import logError from "@/lib/utils/logError";
import { readWidgetSnapshot } from "@/lib/widgets/snapshot";
import { updateWidgets } from "@/lib/widgets/widgets";
import { dayRollover } from "@/shared/domain";
import { LOG_USUAL_ACTION } from "./actions";
import { claimTap } from "./answeredTaps";
import { loggedNotice } from "./loggedNotice";
import { recordAppOpen, replaceNotification, reschedule } from "./notifications";
import { readMealTap, type MealTap } from "./usualTap";

/**
 * "Log it" on a meal reminder without opening Ripe, and "Undo" on the
 * notification that answers it. Works with the app closed: Android starts
 * this task on its own. iOS wakes the app instead, and the tap arrives in
 * `useNotificationRoutes`, which calls `answerMealTap` too.
 */
const TASK = "ripe-notification-buttons";

async function logIt({ identifier, mealId, slot: wanted }: MealTap): Promise<void> {
  const slot = MEAL_TYPE_OPTIONS.find((option) => option.value === wanted)?.value ?? currentSlot();
  const meal = mealTypeLabel(slot, dayRollover(getProfile().data));
  let copyId: string;
  try {
    copyId = copyMeal(mealId, slot);
  } catch (error) {
    logError("Log usual meal error", error);
    await replaceNotification(identifier, {
      title: `Couldn't log ${meal.toLowerCase()}`,
      body: "Tap to add it in Ripe.",
      data: { url: "/app/(add)/manual-meal" },
    });
    return;
  }
  const { eaten, target } = readWidgetSnapshot();
  await replaceNotification(identifier, {
    ...loggedNotice(meal, eaten, target),
    data: { url: "/app", mealId: copyId, slot },
    undo: true,
  });
}

/** Does what the button says, once. */
export async function answerMealTap(tap: MealTap): Promise<void> {
  if (!claimTap(tap.key)) return;
  // Pressing a button is answering: the reminder shouldn't count as ignored.
  recordAppOpen();
  if (tap.action === LOG_USUAL_ACTION) {
    await logIt(tap);
  } else {
    deleteMeal(tap.mealId);
    await Notifications.dismissNotificationAsync(tap.identifier);
  }
  // With the app closed nothing else keeps these current: tonight's reminders and the widgets.
  await Promise.all([reschedule(), updateWidgets()]);
}

/** Call once from index.ts: a closed app must know the task before anything renders. */
export function defineNotificationTask(): void {
  TaskManager.defineTask<Notifications.NotificationTaskPayload>(TASK, async ({ data, error }) => {
    if (error) {
      logError("Notification task error", error);
      return;
    }
    const tap = readMealTap(data);
    if (!tap) return;
    try {
      await answerMealTap(tap);
    } catch (failure) {
      logError("Answer notification error", failure);
    }
  });
}

/** Tells Android to run the task on button presses. Call it from index.ts as well: registering later, from a screen, fails in development builds. */
export async function registerNotificationTask(): Promise<void> {
  if (Platform.OS !== "android") return;
  try {
    await Notifications.registerTaskAsync(TASK);
  } catch (error) {
    logError("Register notification task error", error);
  }
}
