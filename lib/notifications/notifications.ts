import { AppState, Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { useMMKVString } from "react-native-mmkv";
import { useMemo } from "react";
import { storage } from "@/lib/storage/mmkv";
import { getAllMeals } from "@/lib/db/repositories/mealRepository";
import { getProfile } from "@/lib/db/repositories/profileRepository";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import { wouldTapeHelp } from "@/lib/body/replan";
import { isProtected } from "@/lib/body/safety";
import { t } from "@/lib/i18n/engine";
import { reportError, track } from "@/lib/analytics";
import { DEFAULT_SETTINGS, planNotifications, type NotificationSettings } from "./planner";

/**
 * Local notifications: meal reminders, streak and come-back nudges, the
 * weekly plan check-in, the tape reminder and the weekly report.
 *
 * Nothing is sent from the server. The planner works out what should be
 * scheduled from the local state, and `reschedule` swaps the OS schedule for
 * that list whenever the state changes or the app goes to the background.
 * Settings stay on this device (each phone has its own reminders).
 */

const SETTINGS_KEY = "notification_settings";
/** The Home card asking to turn reminders on was answered (either way). */
const ASKED_KEY = "notification_asked";
const CHANNEL_ID = "reminders";
/** Only state that changes what the planner says triggers a re-plan. */
const WATCHED_KEYS = new Set(["meals", "profile", SETTINGS_KEY, "first_day_of_week_preference"]);
const DEBOUNCE_MS = 1500;

export type StoredNotificationSettings = NotificationSettings & {
  /** Master switch. Off until the user turns reminders on. */
  enabled: boolean;
};

const DEFAULT_STORED: StoredNotificationSettings = { ...DEFAULT_SETTINGS, enabled: false };

function parseSettings(raw: string | undefined): StoredNotificationSettings {
  if (!raw) return DEFAULT_STORED;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredNotificationSettings>;
    return {
      ...DEFAULT_STORED,
      ...parsed,
      slotTimes: { ...DEFAULT_STORED.slotTimes, ...parsed.slotTimes },
    };
  } catch {
    return DEFAULT_STORED;
  }
}

export function getNotificationSettings(): StoredNotificationSettings {
  return parseSettings(storage.getString(SETTINGS_KEY));
}

export function useNotificationSettings(): StoredNotificationSettings {
  const [raw] = useMMKVString(SETTINGS_KEY, storage);
  return useMemo(() => parseSettings(raw), [raw]);
}

export function updateNotificationSettings(patch: Partial<StoredNotificationSettings>): void {
  storage.set(SETTINGS_KEY, JSON.stringify({ ...getNotificationSettings(), ...patch }));
}

export function hasAskedForNotifications(): boolean {
  return storage.getBoolean(ASKED_KEY) ?? false;
}

export function markAskedForNotifications(): void {
  storage.set(ASKED_KEY, true);
}

// --- Permission ----------------------------------------------------------------

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: t("notifications.channel"),
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

/**
 * Asks for permission (the OS prompt, once) and turns reminders on if granted.
 * Returns whether notifications can be shown.
 */
export async function enableNotifications(): Promise<boolean> {
  markAskedForNotifications();
  try {
    // Android 13+ only shows the prompt once a channel exists.
    await ensureChannel();
    const current = await Notifications.getPermissionsAsync();
    let { granted } = current;
    if (!granted && current.canAskAgain) {
      ({ granted } = await Notifications.requestPermissionsAsync());
    }
    track("notifications_permission", { granted });
    if (granted) updateNotificationSettings({ enabled: true });
    return granted;
  } catch (error) {
    reportError(error, "enableNotifications");
    return false;
  }
}

export function disableNotifications(): void {
  updateNotificationSettings({ enabled: false });
}

/** Whether the OS lets us notify (the user may have revoked it in system settings). */
export async function canNotify(): Promise<boolean> {
  try {
    return (await Notifications.getPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

// --- Scheduling ----------------------------------------------------------------

let rescheduling: Promise<void> = Promise.resolve();

/** Replaces the scheduled notifications with what the planner wants now. */
export function reschedule(): Promise<void> {
  // Serialise: two overlapping runs could both schedule the same reminder.
  rescheduling = rescheduling.then(doReschedule, doReschedule);
  return rescheduling;
}

async function doReschedule(): Promise<void> {
  try {
    const settings = getNotificationSettings();
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    if (!settings.enabled || !(await canNotify())) {
      if (scheduled.length) await Notifications.cancelAllScheduledNotificationsAsync();
      return;
    }

    const profile = getProfile();
    const data = profile.data;
    const wanted = planNotifications({
      settings,
      meals: getAllMeals(),
      now: Date.now(),
      weekStartsOn: getFirstDayOfWeek(data?.country),
      planUpdatedAt: data && data.goalReachedAt === undefined ? profile.planUpdatedAt : undefined,
      phaseStartedAt: data?.phaseStartedAt,
      wantsTape: !!data && !profile.hasDeclinedTape && wouldTapeHelp(data),
      isCalibrating: !!data && data.weighedAt === undefined,
      // No guilt-tripping anyone pregnant or with an eating disorder.
      voice:
        data?.motivation && !isProtected(data) ? { sex: data.sex, motivation: data.motivation } : undefined,
      t: (key, params) => t(key, params),
    });

    const wantedIds = new Set(wanted.map((n) => n.id));
    const scheduledIds = new Set(scheduled.map((n) => n.identifier));
    await Promise.all(
      scheduled
        .filter((n) => !wantedIds.has(n.identifier))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
    await ensureChannel();
    for (const n of wanted) {
      if (scheduledIds.has(n.id)) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: n.id,
        content: { title: n.title, body: n.body, data: { url: n.url, kind: n.kind } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at, channelId: CHANNEL_ID },
      });
    }
  } catch (error) {
    reportError(error, "rescheduleNotifications");
  }
}

let started = false;

/** Shows notifications in the foreground and keeps the schedule current. */
export function startNotifications(): () => void {
  if (started) return () => undefined;
  started = true;

  Notifications.setNotificationHandler({
    handleNotification: () =>
      Promise.resolve({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  const soon = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void reschedule(), DEBOUNCE_MS);
  };

  const keys = storage.addOnValueChangedListener((key) => {
    if (WATCHED_KEYS.has(key)) soon();
  });
  // Going to the background is the last chance to plan before the app sleeps;
  // coming back, the clock may have moved past a day boundary.
  const appState = AppState.addEventListener("change", (state) => {
    if (state === "background" || state === "active") void reschedule();
  });
  void reschedule();

  return () => {
    started = false;
    if (timer) clearTimeout(timer);
    keys.remove();
    appState.remove();
  };
}
