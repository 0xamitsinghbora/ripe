import { AppState, Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { useMMKVString } from "react-native-mmkv";
import { useMemo } from "react";
import { parseJson, readJson, storage, writeJson } from "@/lib/storage/mmkv";
import { kindsToMute, newlyDelivered, pruneHistory, type Delivery } from "./ignored";
import { readCachedEntitlement } from "@/lib/pricing/entitlementLogic";
import { DAY_MS } from "@/shared/math";
import { getAllMeals } from "@/lib/db/repositories/mealRepository";
import { getProfile } from "@/lib/db/repositories/profileRepository";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import { readLastCheckInRecalibration } from "@/lib/api/client";
import logError from "@/lib/utils/logError";
import {
  DEFAULT_SETTINGS,
  planNotifications,
  resolveNotificationVoice,
  type MealSlot,
  type NotificationKind,
  type NotificationRoute,
  type NotificationSettings,
} from "./planner";
import { usualMealFor, type UsualMeal } from "@/lib/meal/usualMeal";
import { LOG_USUAL_ACTION, OTHER_MEAL_ACTION, REST_NOTIFICATION_ID, UNDO_LOG_ACTION } from "./actions";
import { getActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { formatPrepTask, prepTasksForEvening } from "@/lib/mealPlan/prep";
import { coachPersona } from "@/lib/coach/persona";
import foodDisplayName from "@/shared/plans/foodDisplayName";
import { addLocalDays, dayOf } from "@/lib/progress/streaks";
import { getWeeklyReport } from "@/lib/progress/weeklyReport";
import { skippedDaySet } from "@/lib/plans/pauseActions";
import { getDailyHydration, getHydrationTarget, hydrationLogKey } from "@/lib/nutrition/hydration";
import { getDayTargets } from "@/lib/db/repositories/dayTargetRepository";
import { isPaused } from "@/shared/nutrition/dayTargets";
import { type Profile, dayRollover, hasLifestyleConditions } from "@/shared/domain";
import { resolvePricingMarket } from "@/shared/pricing/catalog";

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
const WATCHED_KEYS = new Set([
  "meals",
  "profile",
  "active_meal_plan",
  "day_targets",
  SETTINGS_KEY,
  "first_day_of_week_preference",
]);
const DEBOUNCE_MS = 1500;
const USUAL_MEAL_CATEGORY = "usual-meal";
const MEAL_LOGGED_CATEGORY = "meal-logged";

type StoredNotificationSettings = NotificationSettings & {
  /** Master switch. Off until the user turns reminders on. */
  enabled: boolean;
};

const DEFAULT_STORED: StoredNotificationSettings = { ...DEFAULT_SETTINGS, enabled: false };

function parseSettings(raw: string | undefined): StoredNotificationSettings {
  const parsed = parseJson<Partial<StoredNotificationSettings> | null>(raw, null);
  if (!parsed) return DEFAULT_STORED;
  return {
    ...DEFAULT_STORED,
    ...parsed,
    mealSlots: { ...DEFAULT_STORED.mealSlots, ...parsed.mealSlots },
    slotTimes: { ...DEFAULT_STORED.slotTimes, ...parsed.slotTimes },
    quietHours: { ...DEFAULT_STORED.quietHours, ...parsed.quietHours },
  };
}

function getNotificationSettings(): StoredNotificationSettings {
  return parseSettings(storage.getString(SETTINGS_KEY));
}

export function useNotificationSettings(): StoredNotificationSettings {
  const [raw] = useMMKVString(SETTINGS_KEY, storage);
  return useMemo(() => parseSettings(raw), [raw]);
}

export function updateNotificationSettings(patch: Partial<StoredNotificationSettings>): void {
  writeJson(SETTINGS_KEY, { ...getNotificationSettings(), ...patch });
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
    name: "Reminders",
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

/** The buttons on notifications. "Log it" and "Undo" work without opening Ripe (backgroundLog.ts). */
async function ensureCategories(): Promise<void> {
  await Notifications.setNotificationCategoryAsync(USUAL_MEAL_CATEGORY, [
    { identifier: LOG_USUAL_ACTION, buttonTitle: "Log it", options: { opensAppToForeground: false } },
    { identifier: OTHER_MEAL_ACTION, buttonTitle: "Something else", options: { opensAppToForeground: true } },
  ]);
  await Notifications.setNotificationCategoryAsync(MEAL_LOGGED_CATEGORY, [
    { identifier: UNDO_LOG_ACTION, buttonTitle: "Undo", options: { opensAppToForeground: false } },
  ]);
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
    if (granted) updateNotificationSettings({ enabled: true });
    return granted;
  } catch (error) {
    logError("enableNotifications error", error);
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

// --- Trial ---------------------------------------------------------------------------

/** When the user's free trial ends, from the cached entitlement; undefined when not on one. */
function trialEndsAt(): number | undefined {
  const entitlement = readCachedEntitlement(storage)?.entitlement;
  if (entitlement?.status !== "trialing" || !entitlement.expiresAt) return undefined;
  const ends = Date.parse(entitlement.expiresAt);
  return Number.isFinite(ends) ? ends : undefined;
}

// --- Ignored reminders -----------------------------------------------------------

/** What the last run scheduled, to tell later which reminders went out. */
const SCHEDULED_LOG_KEY = "notification_scheduled_log";
const DELIVERIES_KEY = "notification_deliveries";
const APP_OPENS_KEY = "app_opens";

/** Notes an app open: a reminder followed by one within the hour counts as answered. */
export function recordAppOpen(now = Date.now()): void {
  writeJson(APP_OPENS_KEY, pruneHistory([...readJson<number[]>(APP_OPENS_KEY, []), now], now));
}

/**
 * Logs the reminders that went out since the last run and mutes kinds the
 * user keeps ignoring. Returns the settings to plan with.
 */
function muteIgnoredKinds(settings: StoredNotificationSettings, now: number): StoredNotificationSettings {
  const delivered = newlyDelivered(readJson<Delivery[]>(SCHEDULED_LOG_KEY, []), now);
  const deliveries = pruneHistory([...readJson<Delivery[]>(DELIVERIES_KEY, []), ...delivered], now);
  writeJson(DELIVERIES_KEY, deliveries);
  const newlyMuted = kindsToMute(deliveries, readJson<number[]>(APP_OPENS_KEY, []), now).filter(
    (kind) => settings.mutedKinds[kind] === undefined,
  );
  if (newlyMuted.length === 0) return settings;
  const mutedKinds = { ...settings.mutedKinds, ...Object.fromEntries(newlyMuted.map((kind) => [kind, now])) };
  updateNotificationSettings({ mutedKinds });
  return { ...settings, mutedKinds };
}

/**
 * Turns a kind back on after it muted itself, and forgets its ignored
 * reminders so it doesn't mute again at once. Call it when the user switches
 * that reminder on in Reminders.
 */
export function unmuteNotificationKind(kind: NotificationKind): void {
  const settings = getNotificationSettings();
  const { [kind]: _dropped, ...mutedKinds } = settings.mutedKinds;
  writeJson(DELIVERIES_KEY, readJson<Delivery[]>(DELIVERIES_KEY, []).filter((d) => d.kind !== kind));
  updateNotificationSettings({ mutedKinds });
}

// --- One-off ---------------------------------------------------------------------

/**
 * Shows a notification now, but only when the user has left the app: a
 * plan that finishes while they wait on screen needs no ping. Respects the
 * reminders switch and the OS permission.
 */
export async function notifyNowIfAway(content: {
  title: string;
  body: string;
  url: NotificationRoute;
  data?: Record<string, string>;
}): Promise<void> {
  if (AppState.currentState === "active") return;
  try {
    if (!getNotificationSettings().enabled || !(await canNotify())) return;
    await ensureChannel();
    await Notifications.scheduleNotificationAsync({
      content: { title: content.title, body: content.body, data: { url: content.url, ...content.data } },
      trigger: Platform.OS === "android" ? { channelId: CHANNEL_ID } : null,
    });
  } catch (error) {
    logError("notifyNowIfAway error", error);
  }
}

/** Puts a new message where a notification was, after one of its buttons was pressed. */
export async function replaceNotification(
  identifier: string,
  content: { title: string; body: string; data: Record<string, unknown>; undo?: boolean },
): Promise<void> {
  await ensureChannel();
  await ensureCategories();
  await Notifications.dismissNotificationAsync(identifier);
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: {
      title: content.title,
      body: content.body,
      data: content.data,
      ...(content.undo ? { categoryIdentifier: MEAL_LOGGED_CATEGORY } : {}),
    },
    trigger: Platform.OS === "android" ? { channelId: CHANNEL_ID } : null,
  });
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
    const now = Date.now();
    // Samples and the rest timer have their own schedules.
    const scheduled = (await Notifications.getAllScheduledNotificationsAsync()).filter(
      ({ identifier }) => !identifier.startsWith("demo:") && identifier !== REST_NOTIFICATION_ID,
    );
    const stored = getNotificationSettings();
    if (!stored.enabled || !(await canNotify())) {
      await Promise.all(scheduled.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
      writeJson(SCHEDULED_LOG_KEY, []);
      return;
    }
    const settings = muteIgnoredKinds(stored, now);

    const profile = getProfile();
    const data = profile.data;
    const rollover = dayRollover(data);
    const wanted = planNotifications({
      settings,
      meals: getAllMeals(),
      now,
      weekStartsOn: getFirstDayOfWeek(),
      planUpdatedAt: data && data.goalReachedAt === undefined ? profile.planUpdatedAt : undefined,
      phaseStartedAt: data?.phaseStartedAt,
      wantsTape: !!data && !profile.hasDeclinedTape && (readLastCheckInRecalibration()?.wantsTape ?? false),
      isCalibrating: !!data && data.weighedAt === undefined,
      hasLifestyleCondition: Boolean(data && hasLifestyleConditions(data)),
      prep: planPrep(data?.dietaryPreference, rollover),
      weekly: weekToSunday(profile.targets, rollover),
      rolloverMinutes: rollover,
      isWaterDone: !!data && getDailyHydration().totalMl >= getHydrationTarget(data.weight, data.sex),
      ramzanMode: data?.ramzanMode,
      voice: resolveNotificationVoice(data, settings.nudgeTone),
      trialEndsAt: trialEndsAt(),
      trialDays: resolvePricingMarket(data?.country).trialDays || undefined,
      skippedDays: skippedDaySet(now),
      usual: usualMeals(now),
      paused: isPaused(getDayTargets().pause, dayOf(now, rollover)),
    });

    // The coach's own reminders come from the coach: "Arjun · Tonight's prep".
    const coach = coachPersona(data);
    for (const n of wanted) {
      if (COACH_KINDS.has(n.kind)) n.title = `${coach.name} · ${n.title}`;
    }

    const wantedById = new Map(wanted.map((n) => [n.id, n]));
    const unchangedIds = new Set<string>();
    const toCancel: string[] = [];
    for (const existing of scheduled) {
      const target = wantedById.get(existing.identifier);
      if (!target) {
        toCancel.push(existing.identifier);
        continue;
      }
      const { title, body, data: sent } = existing.content;
      if (title === target.title && body === target.body && sent.mealId === target.usual?.mealId) {
        unchangedIds.add(existing.identifier);
      } else {
        toCancel.push(existing.identifier);
      }
    }
    await Promise.all(
      toCancel.map((id) => Notifications.cancelScheduledNotificationAsync(id)),
    );
    await ensureChannel();
    await ensureCategories();
    for (const n of wanted) {
      if (unchangedIds.has(n.id)) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: n.id,
        content: {
          title: n.title,
          body: n.body,
          data: { url: n.url, kind: n.kind, ...n.usual },
          ...(n.usual ? { categoryIdentifier: USUAL_MEAL_CATEGORY } : {}),
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at, channelId: CHANNEL_ID },
      });
    }
    writeJson(SCHEDULED_LOG_KEY, wanted.map(({ kind, at }) => ({ kind, at })));
  } catch (error) {
    logError("rescheduleNotifications error", error);
  }
}

/** What's usually eaten at each meal, for its reminder. */
function usualMeals(now: number): Partial<Record<MealSlot, UsualMeal>> {
  const meals = getAllMeals();
  const usual: Partial<Record<MealSlot, UsualMeal>> = {};
  for (const slot of ["breakfast", "lunch", "dinner"] as const) {
    const meal = usualMealFor(slot, meals, now);
    if (meal) usual[slot] = meal;
  }
  return usual;
}

/** Reminders the coach signs: what to prep, drink and get back to, and the week. */
const COACH_KINDS: ReadonlySet<NotificationKind> = new Set<NotificationKind>(["prep", "hydration", "nudge", "weekly"]);

/**
 * The week the Sunday report sums up, Monday to the coming Sunday, counted
 * from what's logged so far. Rescheduling runs on every change, so by Sunday
 * evening it holds the whole week.
 */
function weekToSunday(targets: Profile["targets"], rollover: number) {
  const today = dayOf(Date.now(), rollover);
  const sunday = addLocalDays(today, (7 - new Date(today).getDay()) % 7);
  const report = getWeeklyReport({
    meals: getAllMeals(),
    targets,
    weighIns: [],
    workoutTimes: [],
    weekOf: sunday,
    weekStartsOn: 1,
    rolloverMinutes: rollover,
    now: Date.now(),
    skippedDays: skippedDaySet(),
  });
  return {
    daysLogged: report.daysLogged,
    daysElapsed: report.daysElapsed,
    avgCalories: report.avgCalories,
    avgProtein: report.avgProtein,
  };
}

/** The active plan's prep for this evening and the next six, worded for the reminder. */
function planPrep(diet: string | undefined, rollover = 0): { day: number; tasks: string[] }[] {
  const plan = getActiveMealPlan();
  if (!plan) return [];
  const today = dayOf(Date.now(), rollover);
  return Array.from({ length: 7 }, (_, i) => {
    const day = addLocalDays(today, i);
    const tasks = prepTasksForEvening(plan, new Date(day)).map((task) =>
      formatPrepTask(task.kind, foodDisplayName(task.food, diet))
    );
    return { day, tasks };
  });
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
    if (WATCHED_KEYS.has(key) || key === hydrationLogKey()) soon();
  });
  // Going to the background is the last chance to plan before the app sleeps;
  // coming back, the clock may have moved past a day boundary.
  const appState = AppState.addEventListener("change", (state) => {
    if (state === "active") recordAppOpen();
    if (state === "background" || state === "active") void reschedule();
  });
  recordAppOpen();
  void reschedule();

  return () => {
    started = false;
    if (timer) clearTimeout(timer);
    keys.remove();
    appState.remove();
  };
}

/**
 * Schedules a short burst of real sample notifications (2s, 5s, 8s, 11s from now)
 * using the user's current tone and motivations so they can preview them immediately.
 */
export async function sendDemoNotifications(): Promise<number> {
  const granted = (await canNotify()) || (await enableNotifications());
  if (!granted) return 0;

  await ensureChannel();
  const settings = getNotificationSettings();
  const data = getProfile().data;
  const rollover = dayRollover(data);

  // Build synthetic meal histories anchored to 08:00 today so the planner
  // generates the real streak milestone and Day 2 / 5 / 12 come-back nudges.
  const DAY = DAY_MS;
  const simDay = new Date();
  simDay.setHours(8, 0, 0, 0);
  const simNow = simDay.getTime();
  const demoSettings: NotificationSettings = {
    ...settings,
    mealReminders: false,
    nudges: true,
    planUpdates: false,
    weeklyReport: false,
    prepReminders: false,
    quietHours: { enabled: false, start: 0, end: 0 },
  };
  const fallbackProfile = {
    sex: data?.sex ?? ("male" as const),
    motivations: data?.motivations?.length ? data.motivations : (["health", "prove"] as const),
  };
  const voice = resolveNotificationVoice(
    {
      sex: fallbackProfile.sex,
      motivations: [...fallbackProfile.motivations],
    },
    settings.nudgeTone,
  );
  const streakSample = planNotifications({
    settings: demoSettings,
    meals: [1, 2, 3, 4, 5, 6].map((d) => ({ status: "done" as const, createdAt: simNow - d * DAY, mealType: "lunch" as const })),
    now: simNow,
    weekStartsOn: getFirstDayOfWeek(),
    wantsTape: false,
    rolloverMinutes: rollover,
    voice,
  }).find((n) => n.kind === "streak");

  const nudgesSample = planNotifications({
    settings: demoSettings,
    meals: [{ status: "done" as const, createdAt: simNow - 12 * DAY, mealType: "lunch" as const }],
    now: simNow - 11 * DAY,
    weekStartsOn: getFirstDayOfWeek(),
    wantsTape: false,
    rolloverMinutes: rollover,
    voice,
  }).filter((n) => n.kind === "nudge");

  const samples = [streakSample, ...nudgesSample].filter((n): n is NonNullable<typeof n> => !!n);
  const baseAt = Date.now();
  await Promise.all(
    samples.map((n, index) =>
      Notifications.scheduleNotificationAsync({
        identifier: `demo:${n.kind}:${baseAt}:${index}`,
        content: { title: n.title, body: n.body, data: { url: n.url, kind: n.kind } },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: baseAt + (2 + index * 3) * 1000,
          channelId: CHANNEL_ID,
        },
      }),
    ),
  );
  return samples.length;
}
