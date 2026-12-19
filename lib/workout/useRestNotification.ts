import * as Notifications from "expo-notifications";
import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { REST_NOTIFICATION_ID, SKIP_REST_ACTION } from "@/lib/notifications/actions";
import { canNotify } from "@/lib/notifications/notifications";
import { formatTime } from "@/lib/units/temporal";
import useWeightUnit from "@/lib/units/useWeightUnit";
import logError from "@/lib/utils/logError";
import { currentExercise, restLeft } from "./liveSession";
import { nextSetLine } from "./restNotice";

const CATEGORY = "rest";
const CHANNEL_ID = "workout";

/** Says when rest ends, then that it has. One notification: the second replaces the first. */
async function showRest(endsAt: number, next: string): Promise<void> {
  if (!(await canNotify())) return;
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: "Workout rest timer",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  await Notifications.setNotificationCategoryAsync(CATEGORY, [
    { identifier: SKIP_REST_ACTION, buttonTitle: "Skip", options: { opensAppToForeground: true } },
  ]);
  const data = { kind: "rest" };
  await Notifications.scheduleNotificationAsync({
    identifier: REST_NOTIFICATION_ID,
    content: {
      title: `Rest until ${formatTime(endsAt, { seconds: true })}`,
      body: next,
      data,
      categoryIdentifier: CATEGORY,
      sticky: true,
    },
    trigger: Platform.OS === "android" ? { channelId: CHANNEL_ID } : null,
  });
  await Notifications.scheduleNotificationAsync({
    identifier: REST_NOTIFICATION_ID,
    content: { title: "Rest's over", body: next, data },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: endsAt, channelId: CHANNEL_ID },
  });
}

async function clearRest(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(REST_NOTIFICATION_ID);
  await Notifications.dismissNotificationAsync(REST_NOTIFICATION_ID);
}

/**
 * While resting with the app in the background, a notification says when the
 * rest ends and what's next, and "Skip" goes straight to that set. Nothing
 * shows while the app is open: the rest screen is there.
 */
export default function useRestNotification(): void {
  const { activeSession, restTimer, skipRestTimer, resumeWorkout } = useWorkoutSession();
  const unit = useWeightUnit();
  const line = activeSession ? nextSetLine(activeSession, currentExercise(activeSession)?.instanceId, unit) : "";
  const { active, endsAt } = restTimer;

  useEffect(() => {
    if (!active) return;
    const sub = AppState.addEventListener("change", (state) => {
      const job =
        state === "background" && restLeft(endsAt, Date.now()) > 0 ? showRest(endsAt, line) : state === "active" ? clearRest() : null;
      job?.catch((error: unknown) => {
        logError("Rest notification error", error);
      });
    });
    return () => {
      sub.remove();
    };
  }, [active, endsAt, line]);

  const answer = useRef({ skipRestTimer, resumeWorkout });
  useEffect(() => {
    answer.current = { skipRestTimer, resumeWorkout };
  }, [skipRestTimer, resumeWorkout]);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(({ actionIdentifier, notification }) => {
      if (notification.request.identifier !== REST_NOTIFICATION_ID) return;
      if (actionIdentifier === SKIP_REST_ACTION) answer.current.skipRestTimer();
      answer.current.resumeWorkout();
      clearRest().catch((error: unknown) => {
        logError("Rest notification error", error);
      });
    });
    return () => {
      sub.remove();
    };
  }, []);
}
