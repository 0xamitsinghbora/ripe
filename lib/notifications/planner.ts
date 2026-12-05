import type { Meal, Motivation } from "@/lib/db/types";
import { addLocalDays, dayOf, getStreak, isLogged } from "@/lib/progress/streaks";

/**
 * Decides which local notifications should be scheduled right now. Pure: the
 * scheduler calls it on launch, on backgrounding and after each log, then
 * swaps the OS schedule for its answer. Because it is re-run whenever the app
 * is used, reminders anchored to "now" would never fire for active users,
 * which is the point: they only reach people who stopped opening the app.
 * Everything else is anchored to stable times (a meal slot, the last log, the
 * plan's last update) so re-planning doesn't push it back.
 */

export type NotificationKind = "meal" | "streak" | "nudge" | "plan" | "tape" | "weekly";

export type MealSlot = "breakfast" | "lunch" | "dinner";

/** Minutes after midnight. */
export type SlotTimes = Record<MealSlot, number>;

export type NotificationSettings = {
  mealReminders: boolean;
  slotTimes: SlotTimes;
  /** Streak-at-risk and come-back nudges. */
  nudges: boolean;
  /** Weekly plan check-in and the measuring-tape reminder. */
  planUpdates: boolean;
  weeklyReport: boolean;
};

export const DEFAULT_SETTINGS: NotificationSettings = {
  mealReminders: true,
  slotTimes: { breakfast: 8 * 60 + 30, lunch: 13 * 60, dinner: 19 * 60 + 30 },
  nudges: true,
  planUpdates: true,
  weeklyReport: true,
};

export type PlannedNotification = {
  /** Stable for the same reminder, so re-planning leaves it scheduled. */
  id: string;
  kind: NotificationKind;
  at: number;
  title: string;
  body: string;
  /** Route opened on tap. */
  url: string;
};

export type Translate = (key: string, params?: Record<string, string | number>) => string;

export type PlannerInput = {
  settings: NotificationSettings;
  meals: Pick<Meal, "status" | "createdAt" | "mealType">[];
  now: number;
  weekStartsOn: number;
  /** When the plan last moved by itself, if a plan is running. */
  planUpdatedAt?: number;
  /** When the current phase started; anchors the tape reminder. */
  phaseStartedAt?: number;
  /** A tape measurement would sharpen the plan and the user hasn't declined. */
  wantsTape: boolean;
  /** The weight is still the remembered one: weigh-ins would fix the goal date. */
  isCalibrating?: boolean;
  /**
   * Who they are and why they started. When set, streak and come-back
   * nudges switch to tough-love copy: a title in their sex's voice and a body
   * that quotes their reason back. Leave unset for protected users.
   */
  voice?: { sex: "male" | "female"; motivation: Motivation };
  t: Translate;
};

const DAY = 24 * 60 * 60 * 1000;
/** Meal reminders are scheduled this many days ahead. */
const MEAL_DAYS_AHEAD = 7;
/** After this many days without a log, meal reminders stop and nudges take over. */
const QUIET_AFTER_DAYS = 3;
/** Come-back nudges, in days after the last log. */
const NUDGE_DAYS = [2, 5, 12];
const NUDGE_HOUR = 18;
const STREAK_RISK_HOUR = 20;
const MIN_STREAK_TO_GUARD = 2;
const PLAN_CHECK_IN_DAYS = 7;
/** Until the first weigh-ins, ask sooner: they turn a guess into a date. */
const CALIBRATION_DAYS = 2;
const MORNING_HOUR = 9;
const TAPE_DAYS = [3, 17, 31];
/** Weekly reports go only to people who logged lately. */
const WEEKLY_ACTIVE_DAYS = 14;

/** A logged meal counts for the slot whose window it falls in. */
const SLOT_WINDOWS: Record<MealSlot, [number, number]> = {
  breakfast: [4, 11],
  lunch: [11, 16],
  dinner: [16, 24],
};

const SLOT_TYPES: Record<MealSlot, string> = {
  breakfast: "breakfast",
  lunch: "lunch",
  dinner: "dinner",
};

function at(day: number, minutes: number): number {
  const date = new Date(day);
  date.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return date.getTime();
}

function isSlotLogged(meals: PlannerInput["meals"], day: number, slot: MealSlot): boolean {
  const [from, to] = SLOT_WINDOWS[slot];
  return meals.some((m) => {
    if (!isLogged(m) || dayOf(m.createdAt) !== day) return false;
    if (m.mealType === SLOT_TYPES[slot]) return true;
    const hour = new Date(m.createdAt).getHours();
    return hour >= from && hour < to;
  });
}

export function planNotifications(input: PlannerInput): PlannedNotification[] {
  const { settings, meals, now, t } = input;
  const planned: PlannedNotification[] = [];
  const today = dayOf(now);
  const logged = meals.filter(isLogged);
  const lastLog = logged.reduce<number | undefined>((max, m) => (max === undefined || m.createdAt > max ? m.createdAt : max), undefined);
  const streak = getStreak(meals, now);

  // Tough-love copy: `push.<sex>.<moment>` titles, `why.<motivation>.<moment>` bodies.
  const { voice } = input;
  const pushTitle = (moment: string, fallback: string) =>
    voice ? t(`notifications.push.${voice.sex}.${moment}`, { count: streak.current }) : fallback;
  const pushBody = (moment: string, fallback: string) =>
    voice ? t(`notifications.why.${voice.motivation}.${moment}`) : fallback;

  const add = (n: Omit<PlannedNotification, "id">) => {
    if (n.at > now) planned.push({ ...n, id: `${n.kind}:${n.at}` });
  };

  // --- Meal reminders ---------------------------------------------------------
  if (settings.mealReminders && lastLog !== undefined) {
    const quietFrom = addLocalDays(dayOf(lastLog), QUIET_AFTER_DAYS + 1);
    for (let i = 0; i < MEAL_DAYS_AHEAD; i++) {
      const day = addLocalDays(today, i);
      if (day >= quietFrom) break;
      for (const slot of ["breakfast", "lunch", "dinner"] as const) {
        if (isSlotLogged(meals, day, slot)) continue;
        add({
          kind: "meal",
          at: at(day, settings.slotTimes[slot]),
          title: t(`notifications.meal.${slot}.title`),
          body: t(`notifications.meal.${slot}.body`),
          url: "/app/(add)/manual-meal",
        });
      }
    }
  }

  // --- Nudges -----------------------------------------------------------------
  if (settings.nudges && lastLog !== undefined) {
    if (!streak.isTodayLogged && streak.current >= MIN_STREAK_TO_GUARD) {
      add({
        kind: "streak",
        at: at(today, STREAK_RISK_HOUR * 60 + 30),
        title: pushTitle("streak", t("notifications.streak.title", { count: streak.current })),
        body: pushBody("streak", t("notifications.streak.body")),
        url: "/app/(add)/manual-meal",
      });
    }
    NUDGE_DAYS.forEach((days, index) => {
      add({
        kind: "nudge",
        at: at(addLocalDays(dayOf(lastLog), days), NUDGE_HOUR * 60),
        title: pushTitle(`nudge${index}`, t(`notifications.nudge.${index}.title`)),
        body: pushBody(`nudge${index}`, t(`notifications.nudge.${index}.body`)),
        url: "/app",
      });
    });
  }

  // --- Plan -------------------------------------------------------------------
  if (settings.planUpdates && input.planUpdatedAt !== undefined) {
    // The morning of the day it's due, or the moment it's due if that's later.
    // Once overdue, the Home card carries it: no notification.
    const calibrating = input.isCalibrating === true;
    const due = input.planUpdatedAt + (calibrating ? CALIBRATION_DAYS : PLAN_CHECK_IN_DAYS) * DAY;
    add({
      kind: "plan",
      at: Math.max(at(dayOf(due), MORNING_HOUR * 60), due),
      title: t(calibrating ? "notifications.calibrate.title" : "notifications.plan.title"),
      body: t(calibrating ? "notifications.calibrate.body" : "notifications.plan.body"),
      url: "/app",
    });
  }

  const { phaseStartedAt } = input;
  if (settings.planUpdates && input.wantsTape && phaseStartedAt !== undefined) {
    const next = TAPE_DAYS.map((d) => at(addLocalDays(dayOf(phaseStartedAt), d), 10 * 60)).find((ms) => ms > now);
    if (next !== undefined) {
      add({
        kind: "tape",
        at: next,
        title: t("notifications.tape.title"),
        body: t("notifications.tape.body"),
        url: "/app/(settings)/tape",
      });
    }
  }

  // --- Weekly report ----------------------------------------------------------
  if (settings.weeklyReport && lastLog !== undefined && now - lastLog < WEEKLY_ACTIVE_DAYS * DAY) {
    const offset = (new Date(today).getDay() - input.weekStartsOn + 7) % 7;
    let start = addLocalDays(today, offset === 0 ? 0 : 7 - offset);
    if (at(start, MORNING_HOUR * 60) <= now) start = addLocalDays(start, 7);
    add({
      kind: "weekly",
      at: at(start, MORNING_HOUR * 60),
      title: t("notifications.weekly.title"),
      body: t("notifications.weekly.body"),
      url: "/app/(home)/weekly-report",
    });
  }

  return planned.sort((a, b) => a.at - b.at);
}
