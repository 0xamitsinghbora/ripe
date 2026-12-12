import { getMotivations, type Meal, type Motivation, type ProfileData } from "@/lib/db/types";
import { isProtected } from "@/lib/body/safety";
import {
  addLocalDays,
  clampDayRolloverMinutes,
  dayOf,
  getStreak,
  isLogged,
  isMilestone,
  isNightShiftRollover,
  wakingDayStart,
} from "@/lib/progress/streaks";

/**
 * Decides which local notifications should be scheduled right now. Pure: the
 * scheduler calls it on launch, on backgrounding and after each log, then
 * swaps the OS schedule for its answer. Because it is re-run whenever the app
 * is used, reminders anchored to "now" would never fire for active users,
 * which is the point: they only reach people who stopped opening the app.
 * Everything else is anchored to stable times (a meal slot, the last log, the
 * plan's last update) so re-planning doesn't push it back.
 */

export type NotificationKind = "meal" | "hydration" | "streak" | "nudge" | "plan" | "tape" | "weekly" | "prep";

export type MealSlot = "breakfast" | "lunch" | "dinner";

export type NudgeTone = "balanced" | "gentle" | "direct";

/** Minutes after midnight. */
export type SlotTimes = Record<MealSlot, number>;

export type EnabledSlots = Record<MealSlot, boolean>;

export type QuietHours = {
  enabled: boolean;
  /** Minutes from waking-day start (or midnight when rollover is 0). */
  start: number;
  end: number;
};

export type NotificationSettings = {
  mealReminders: boolean;
  mealSlots: EnabledSlots;
  slotTimes: SlotTimes;
  /** Streak-at-risk and come-back nudges. */
  nudges: boolean;
  /** Motivation voice style for streak and come-back nudges. */
  nudgeTone: NudgeTone;
  /** Weekly plan check-in and the measuring-tape reminder. */
  planUpdates: boolean;
  weeklyReport: boolean;
  /** The evening before: soak rajma, ferment batter, set curd (ISS-071). */
  prepReminders: boolean;
  /** Minutes after midnight for evening prep reminders (default 21:00). */
  prepTime: number;
  /** Suppresses non-fasting reminders during sleep hours. */
  quietHours: QuietHours;
};

/** Prep reminders go out after dinner, in time to soak or set curd before bed. */
const PREP_MINUTES = 21 * 60;

export const DEFAULT_MEAL_SLOTS: EnabledSlots = {
  breakfast: true,
  lunch: true,
  dinner: true,
};

export const DEFAULT_QUIET_HOURS: QuietHours = {
  enabled: true,
  start: 22 * 60,
  end: 7 * 60,
};

export const DEFAULT_SETTINGS: NotificationSettings = {
  mealReminders: true,
  mealSlots: { ...DEFAULT_MEAL_SLOTS },
  slotTimes: { breakfast: 8 * 60 + 30, lunch: 13 * 60, dinner: 19 * 60 + 30 },
  nudges: true,
  nudgeTone: "balanced",
  planUpdates: true,
  weeklyReport: true,
  prepReminders: true,
  prepTime: PREP_MINUTES,
  quietHours: { ...DEFAULT_QUIET_HOURS },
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

export type NotificationVoice = {
  tone?: NudgeTone;
  sex: "male" | "female";
  motivations?: Motivation[];
};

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
   * Who they are, why they started, and the chosen tone. When `tone` is
   * `"direct"`, streak and come-back nudges use tough-love copy; `"balanced"`
   * uses focused, motivation-linked coaching without shaming; `"gentle"` or
   * `undefined` uses low-pressure copy (always used for protected users).
   */
  voice?: NotificationVoice;
  /**
   * The meal plan's prep for the coming evenings, already worded ("Soak
   * Rajma"): `day` is the evening's local midnight. Empty or absent without a plan.
   */
  prep?: { day: number; tasks: string[] }[];
  /** Custom waking-day rollover minutes after midnight (`0` = midnight, `360` = 06:00 AM, ISS-090). */
  rolloverMinutes?: number;
  /** Ramzan mode: shifts meal & hydration pings strictly to non-fasting evening/pre-dawn hours (ISS-092). */
  ramzanMode?: boolean;
  t: Translate;
};

const DAY = 24 * 60 * 60 * 1000;
const MINUTE = 60_000;
/** Meal reminders are scheduled this many days ahead. */
const MEAL_DAYS_AHEAD = 7;
/** After this many quiet days without a log, meal reminders pause so nudges can take over cleanly. */
const QUIET_AFTER_DAYS = 1;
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
/** Anti-irritation guard: minimum gap and daily cap for non-fasting reminders. */
const MIN_SPACING_MS = 90 * MINUTE;
const MAX_DAILY_NOTIFICATIONS = 3;

const KIND_PRIORITY: Record<NotificationKind, number> = {
  streak: 7,
  nudge: 6,
  plan: 5,
  weekly: 4,
  prep: 3,
  meal: 2,
  hydration: 2,
  tape: 1,
};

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

/** Places a clock time (`minutes` since midnight) inside waking day `day` starting at `rollover`. */
function clockOnWakingDay(day: number, minutes: number, rollover: number): number {
  if (rollover <= 0 || minutes >= rollover) return at(day, minutes);
  return at(addLocalDays(day, 1), minutes);
}

/** Places a waking-relative hour (0..24h after rollover / midnight) on waking day `day`. */
function wakingAt(day: number, minutesSinceWakeBase: number, rollover: number): number {
  return wakingDayStart(day, rollover) + minutesSinceWakeBase * MINUTE;
}

function isInsideQuietHours(timestamp: number, rollover: number, quiet: QuietHours): boolean {
  if (!quiet.enabled || quiet.start === quiet.end) return false;
  const day = dayOf(timestamp, rollover);
  const wakingMinutes = ((timestamp - wakingDayStart(day, rollover)) / MINUTE + 24 * 60) % (24 * 60);
  if (quiet.start < quiet.end) {
    return wakingMinutes >= quiet.start && wakingMinutes < quiet.end;
  }
  return wakingMinutes >= quiet.start || wakingMinutes < quiet.end;
}

function isSlotLogged(meals: PlannerInput["meals"], day: number, slot: MealSlot, rollover: number): boolean {
  const [from, to] = SLOT_WINDOWS[slot];
  const start = wakingDayStart(day, rollover);
  return meals.some((m) => {
    if (!isLogged(m) || dayOf(m.createdAt, rollover) !== day) return false;
    if (m.mealType === SLOT_TYPES[slot]) return true;
    const hour = rollover > 0
      ? (m.createdAt - start) / 3_600_000
      : new Date(m.createdAt).getHours();
    return hour >= from && hour < to;
  });
}

function selectDayConsolidatedSlot(enabledSlots: EnabledSlots): MealSlot | undefined {
  if (enabledSlots.lunch) return "lunch";
  return (["breakfast", "dinner"] as const).find((slot) => enabledSlots[slot]);
}

function applyDailyBudgetAndSpacing(
  items: PlannedNotification[],
  rollover: number,
  ramzanMode: boolean,
): PlannedNotification[] {
  if (ramzanMode) {
    return items.sort((a, b) => a.at - b.at);
  }

  const byDay = new Map<number, PlannedNotification[]>();
  for (const item of items) {
    const day = dayOf(item.at, rollover);
    const list = byDay.get(day);
    if (list) list.push(item);
    else byDay.set(day, [item]);
  }

  const kept: PlannedNotification[] = [];
  for (const dayItems of byDay.values()) {
    const ordered = [...dayItems].sort(
      (a, b) => KIND_PRIORITY[b.kind] - KIND_PRIORITY[a.kind] || a.at - b.at,
    );
    const chosen: PlannedNotification[] = [];
    for (const candidate of ordered) {
      if (chosen.length >= MAX_DAILY_NOTIFICATIONS) break;
      const tooClose = chosen.some((existing) => Math.abs(existing.at - candidate.at) < MIN_SPACING_MS);
      if (!tooClose) chosen.push(candidate);
    }
    kept.push(...chosen);
  }

  return kept.sort((a, b) => a.at - b.at);
}

export function planNotifications(input: PlannerInput): PlannedNotification[] {
  const { settings, meals, now, t } = input;
  const rollover = clampDayRolloverMinutes(input.rolloverMinutes);
  const shiftMode = isNightShiftRollover(rollover);
  const ramzanMode = input.ramzanMode === true;
  const mealSlots = settings.mealSlots;
  const quietHours = settings.quietHours;
  const planned: PlannedNotification[] = [];
  const today = dayOf(now, rollover);
  const logged = meals.filter(isLogged);
  const lastLog = logged.reduce<number | undefined>((max, m) => (max === undefined || m.createdAt > max ? m.createdAt : max), undefined);
  const streak = getStreak(meals, now, rollover);

  const { voice } = input;
  const tone: NudgeTone = voice ? (voice.tone ?? "direct") : "gentle";

  const pushTitle = (moment: "streak" | "nudge0" | "nudge1" | "nudge2", fallback: string) => {
    const nextStreak = streak.current + 1;
    if (tone === "direct" && voice) {
      return t(`notifications.push.${voice.sex}.${moment}`, { count: streak.current });
    }
    if (tone === "balanced") {
      if (moment === "streak" && isMilestone(nextStreak)) {
        return t("notifications.focus.milestone", { next: nextStreak });
      }
      return t(`notifications.focus.${moment}`, { count: streak.current });
    }
    if (moment === "streak" && isMilestone(nextStreak)) {
      return t("notifications.streak.milestone", { next: nextStreak });
    }
    return fallback;
  };

  // With several reasons, each message quotes the next one round.
  const pushBody = (moment: "streak" | "nudge0" | "nudge1" | "nudge2", turn: number, fallback: string) => {
    const reasons = voice?.motivations ?? [];
    if (tone === "direct" && voice) {
      if (reasons.length === 0) return fallback;
      return t(`notifications.why.${reasons[turn % reasons.length]}.${moment}`);
    }
    if (tone === "balanced") {
      if (reasons.length === 0) return t(`notifications.focus.${moment}Body`);
      return t(`notifications.focusWhy.${reasons[turn % reasons.length]}.${moment}`);
    }
    return fallback;
  };

  const add = (n: Omit<PlannedNotification, "id">, ignoreQuietHours = false) => {
    if (n.at <= now) return;
    if (!ramzanMode && !ignoreQuietHours && isInsideQuietHours(n.at, rollover, quietHours)) return;
    planned.push({ ...n, id: `${n.kind}:${n.at}` });
  };

  // --- Meal reminders (shifted to non-fasting Sehri/Iftar + evening hydration in Ramzan) ---
  if (settings.mealReminders && lastLog !== undefined) {
    const lastLogDay = dayOf(lastLog, rollover);
    const quietFrom = addLocalDays(lastLogDay, QUIET_AFTER_DAYS + 1);
    const mealPrefix = shiftMode ? "notifications.meal.shift" : "notifications.meal";
    const consolidatedSlot = selectDayConsolidatedSlot(mealSlots);
    for (let i = 0; i < MEAL_DAYS_AHEAD; i++) {
      const day = addLocalDays(today, i);
      if (day >= quietFrom) break;
      if (ramzanMode) {
        // Pre-dawn Sehri (04:00) & sunset Iftar (19:00), plus non-fasting hydration checkpoints (20:30, 22:30).
        add({
          kind: "meal",
          at: at(day, 4 * 60),
          title: t("mealType.sehri"),
          body: t(`${mealPrefix}.breakfast.body`),
          url: "/app/(add)/manual-meal",
        }, true);
        add({
          kind: "meal",
          at: at(day, 19 * 60),
          title: t("mealType.iftar"),
          body: t(`${mealPrefix}.dinner.body`),
          url: "/app/(add)/manual-meal",
        }, true);
        for (const hydrationMin of [20 * 60 + 30, 22 * 60 + 30]) {
          add({
            kind: "hydration",
            at: at(day, hydrationMin),
            title: t("notifications.hydration.title"),
            body: t("notifications.hydration.body"),
            url: "/app/(tabs)/diet",
          }, true);
        }
        continue;
      }

      // On the first inactive day after lastLogDay, send at most 1 consolidated slot to prevent notification fatigue.
      const isIdleFollowUpDay = day > lastLogDay && day > today;
      const slotsForDay: readonly MealSlot[] = isIdleFollowUpDay
        ? (consolidatedSlot ? [consolidatedSlot] : [])
        : (["breakfast", "lunch", "dinner"] as const);

      for (const slot of slotsForDay) {
        if (!mealSlots[slot] || isSlotLogged(meals, day, slot, rollover)) continue;
        add({
          kind: "meal",
          at: clockOnWakingDay(day, settings.slotTimes[slot], rollover),
          title: t(`${mealPrefix}.${slot}.title`),
          body: t(`${mealPrefix}.${slot}.body`),
          url: "/app/(add)/manual-meal",
        });
      }
    }
  }

  // --- Nudges -----------------------------------------------------------------
  if (settings.nudges && lastLog !== undefined) {
    if (!streak.isTodayLogged && streak.current >= MIN_STREAK_TO_GUARD) {
      let streakMinutes = STREAK_RISK_HOUR * 60 + 30;
      let streakAt = wakingAt(today, streakMinutes, rollover);
      if (!ramzanMode && isInsideQuietHours(streakAt, rollover, quietHours) && quietHours.start > 60) {
        // Pull streak reminder just before quiet hours start rather than dropping or waking the user.
        streakMinutes = quietHours.start - 15;
        streakAt = wakingAt(today, streakMinutes, rollover);
      }
      add({
        kind: "streak",
        at: streakAt,
        title: pushTitle("streak", t("notifications.streak.title", { count: streak.current })),
        // A different reason each evening the streak is at risk.
        body: pushBody("streak", Math.round(today / DAY), t("notifications.streak.body")),
        url: "/app/(add)/manual-meal",
      });
    }
    NUDGE_DAYS.forEach((days, index) => {
      const moment = `nudge${index}` as "nudge0" | "nudge1" | "nudge2";
      add({
        kind: "nudge",
        at: wakingAt(addLocalDays(dayOf(lastLog, rollover), days), NUDGE_HOUR * 60, rollover),
        title: pushTitle(moment, t(`notifications.nudge.${index}.title`)),
        body: pushBody(moment, index, t(`notifications.nudge.${index}.body`)),
        url: "/app",
      });
    });
  }

  const morningHour = shiftMode ? MORNING_HOUR + 1 : MORNING_HOUR;
  // --- Plan -------------------------------------------------------------------
  if (settings.planUpdates && input.planUpdatedAt !== undefined) {
    // The wake-up morning of the day it's due, or the moment it's due if that's later.
    // Once overdue, the Home card carries it: no notification.
    const calibrating = input.isCalibrating === true;
    const due = input.planUpdatedAt + (calibrating ? CALIBRATION_DAYS : PLAN_CHECK_IN_DAYS) * DAY;
    add({
      kind: "plan",
      at: Math.max(wakingAt(dayOf(due, rollover), morningHour * 60, rollover), due),
      title: t(calibrating ? "notifications.calibrate.title" : "notifications.plan.title"),
      body: t(calibrating ? "notifications.calibrate.body" : "notifications.plan.body"),
      url: "/app",
    });
  }

  const { phaseStartedAt } = input;
  if (settings.planUpdates && input.wantsTape && phaseStartedAt !== undefined) {
    const next = TAPE_DAYS.map((d) => wakingAt(addLocalDays(dayOf(phaseStartedAt, rollover), d), 10 * 60, rollover)).find((ms) => ms > now);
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

  // --- Prep -------------------------------------------------------------------
  if (settings.prepReminders) {
    for (const { day, tasks } of input.prep ?? []) {
      if (tasks.length === 0) continue;
      add({
        kind: "prep",
        at: clockOnWakingDay(day, settings.prepTime, rollover),
        title: t("notifications.prep.title"),
        body: tasks.join(" · "),
        url: "/app/(mealPlan)/prep",
      });
    }
  }

  // --- Weekly report ----------------------------------------------------------
  if (settings.weeklyReport && lastLog !== undefined && now - lastLog < WEEKLY_ACTIVE_DAYS * DAY) {
    const offset = (new Date(today).getDay() - input.weekStartsOn + 7) % 7;
    let start = addLocalDays(today, offset === 0 ? 0 : 7 - offset);
    if (wakingAt(start, morningHour * 60, rollover) <= now) start = addLocalDays(start, 7);
    add({
      kind: "weekly",
      at: wakingAt(start, morningHour * 60, rollover),
      title: t("notifications.weekly.title"),
      body: t("notifications.weekly.body"),
      url: "/app/(home)/weekly-report",
    });
  }

  return applyDailyBudgetAndSpacing(planned, rollover, ramzanMode);
}

/**
 * Derives the motivational notification voice from the user's profile and chosen
 * tone. Protected safety groups always receive undefined (gentle fallback copy).
 */
export function resolveNotificationVoice(
  data?: Pick<ProfileData, "sex" | "motivations" | "motivation" | "safety">,
  tone: NudgeTone = "direct",
): NotificationVoice | undefined {
  if (!data || isProtected(data)) {
    return undefined;
  }
  return { tone, sex: data.sex, motivations: getMotivations(data) };
}
