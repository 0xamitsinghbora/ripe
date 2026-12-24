import { DAY_MS, formatInteger, formatNumber } from "@/shared/math";
import { type Meal, type Motivation, type ProfileData } from "@/shared/domain";
import type { UsualMeal } from "@/lib/meal/usualMeal";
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

export type NotificationKind = "meal" | "hydration" | "streak" | "nudge" | "plan" | "tape" | "weekly" | "prep" | "trial";

export type MealSlot = "breakfast" | "lunch" | "dinner";

export type NudgeTone = "balanced" | "gentle" | "direct";

/** Minutes after midnight. */
type SlotTimes = Record<MealSlot, number>;

type EnabledSlots = Record<MealSlot, boolean>;

type QuietHours = {
  enabled: boolean;
  /** Minutes from waking-day start (or midnight when rollover is 0). */
  start: number;
  end: number;
};

export type NotificationSettings = {
  mealReminders: boolean;
  mealSlots: EnabledSlots;
  slotTimes: SlotTimes;
  /** 2 PM and 5 PM, on days the water goal isn't met yet. */
  waterReminders: boolean;
  /** Streak-at-risk and come-back nudges. */
  nudges: boolean;
  /** Motivation voice style for streak and come-back nudges. */
  nudgeTone: NudgeTone;
  /** Weekly plan check-in and the measuring-tape reminder. */
  planUpdates: boolean;
  weeklyReport: boolean;
  /** The evening before: soak rajma, ferment batter, set curd. */
  prepReminders: boolean;
  /** Minutes after midnight for evening prep reminders (default 21:00). */
  prepTime: number;
  /** Suppresses non-fasting reminders during sleep hours. */
  quietHours: QuietHours;
  /** Most reminders in one day (1 to 5), fasting schedules excepted. */
  maxPerDay: number;
  /**
   * Kinds that went quiet because the user kept ignoring them, with when.
   * Turning that kind back on in Reminders removes it from here.
   */
  mutedKinds: Partial<Record<NotificationKind, number>>;
};

/** Prep reminders go out after dinner, in time to soak or set curd before bed. */
const PREP_MINUTES = 21 * 60;

const DEFAULT_MEAL_SLOTS: EnabledSlots = {
  breakfast: true,
  lunch: true,
  dinner: true,
};

const DEFAULT_QUIET_HOURS: QuietHours = {
  enabled: true,
  start: 22 * 60,
  end: 7 * 60,
};

export const DEFAULT_SETTINGS: NotificationSettings = {
  mealReminders: true,
  mealSlots: { ...DEFAULT_MEAL_SLOTS },
  slotTimes: { breakfast: 8 * 60 + 30, lunch: 13 * 60, dinner: 19 * 60 + 30 },
  waterReminders: true,
  nudges: true,
  nudgeTone: "balanced",
  planUpdates: true,
  weeklyReport: true,
  prepReminders: true,
  prepTime: PREP_MINUTES,
  quietHours: { ...DEFAULT_QUIET_HOURS },
  maxPerDay: 3,
  mutedKinds: {},
};

export type NotificationRoute =
  | "/app"
  | "/app/(add)/manual-meal"
  | "/app/(tabs)/diet"
  | "/app/(tabs)/workout"
  | "/app/(settings)/tape"
  | "/app/(mealPlan)/prep"
  | "/app/(home)/weekly-report"
  | "/app/(settings)/pro"
  | "/app/(share)/intake";

type PlannedNotification = {
  /** Stable for the same reminder, so re-planning leaves it scheduled. */
  id: string;
  kind: NotificationKind;
  at: number;
  title: string;
  body: string;
  /** Route opened on tap. */
  url: NotificationRoute;
  /** The usual meal it offers to log, from a button on the notification. */
  usual?: { mealId: string; slot: MealSlot };
};

type NotificationVoice = {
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
  /** PCOS, prediabetes, or hypothyroidism extends cold-start calibration to 3 weeks (21 days). */
  hasLifestyleCondition?: boolean;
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
  /**
   * The week the Sunday report sums up (Monday to that Sunday), already
   * counted: days logged and the averages over them. Absent: a generic body.
   */
  weekly?: { daysLogged: number; daysElapsed?: number; avgCalories?: number; avgProtein?: number };
  /** Custom waking-day rollover minutes after midnight (`0` = midnight, `360` = 06:00 AM). */
  rolloverMinutes?: number;
  /** Today's water goal is already met: no water reminder today. */
  isWaterDone?: boolean;
  /** Ramzan mode: shifts meal & hydration pings strictly to non-fasting evening/pre-dawn hours. */
  ramzanMode?: boolean;
  /** When a free trial ends, if the user is on one: they were promised a reminder 2 days before. */
  trialEndsAt?: number;
  /** Length of the free trial in days (e.g. 14 on Tier-1 markets). */
  trialDays?: number;
  /** Days the streak passes over (breaks the user came back from, pauses). */
  skippedDays?: ReadonlySet<number>;
  /** What's usually eaten at each slot, offered in its reminder. */
  usual?: Partial<Record<MealSlot, UsualMeal>>;
  /** The plan is paused today: only the trial reminder still goes out. */
  paused?: boolean;
};

type Moment = "streak" | "nudge0" | "nudge1" | "nudge2";

const MEAL_COPY: Record<"normal" | "shift", Record<MealSlot, { title: string; body: string }>> = {
  normal: {
    breakfast: { title: "Breakfast?", body: "Snap it or log it in a tap." },
    lunch: { title: "Time to log lunch", body: "A quick photo keeps today on track." },
    dinner: { title: "Log your dinner", body: "Finish the day so your plan knows how it went." },
  },
  shift: {
    breakfast: { title: "Meal 1 / Wake-up?", body: "Start your waking day with a quick snap or log." },
    lunch: { title: "Time for your mid-shift meal", body: "A quick photo keeps your shift day on track." },
    dinner: { title: "Log your pre-sleep meal", body: "Wrap up your waking day so your targets stay accurate." },
  },
};

const NUDGE_GENTLE: { title: string; body: string }[] = [
  { title: "Pick up where you left off", body: "One logged meal today keeps your plan accurate." },
  { title: "Your plan misses you", body: "Log a meal or weigh in, and it adjusts to how you're really doing." },
  { title: "Ready for a fresh start?", body: "Your targets are waiting. Start with today's next meal." },
];

const DIRECT_TITLES: Record<"male" | "female", Record<Moment, (count: number) => string>> = {
  male: {
    streak: (count) => `${count} days. You're really going to break it now?`,
    nudge0: () => "Is that what your bloodline is capable of?",
    nudge1: () => "Your ancestors survived far worse than a diet.",
    nudge2: () => "Men finish what they start. Do you?",
  },
  female: {
    streak: (count) => `${count} days. Don't hand it back now.`,
    nudge0: () => "You didn't start this to stop at day one.",
    nudge1: () => "The women before you were stronger than an excuse.",
    nudge2: () => "She's still in there. Go get her.",
  },
};

const DIRECT_WHY: Record<Motivation, Record<Moment, string>> = {
  health: {
    streak: "You said this was for your health. One meal before midnight.",
    nudge0: "You said you want clean reports. They start with today's next meal.",
    nudge1: "Your body keeps score even when you don't. Log a meal.",
    nudge2: "Your health didn't take a break. Neither should you.",
  },
  family: {
    streak: "You said this was for your family. One meal keeps the streak.",
    nudge0: "You said you're doing this for your family. They're still counting on you.",
    nudge1: "The people you love want you around for a long time. Log a meal.",
    nudge2: "Do it for them. Start with the next meal.",
  },
  confidence: {
    streak: "You said you want to like the mirror. One meal before midnight.",
    nudge0: "You said you want to feel confident. That comes from showing up.",
    nudge1: "Confidence is built on days like today. Log one meal.",
    nudge2: "The version of you that you're chasing is still waiting.",
  },
  strength: {
    streak: "You said you want to get strong. Strong people don't skip days.",
    nudge0: "You said you want to be strong. Strength is built one meal at a time.",
    nudge1: "Muscle needs fuel. Log what you eat today.",
    nudge2: "Weak days happen. Weak weeks are a choice.",
  },
  event: {
    streak: "You said you have a big day coming. It's getting closer.",
    nudge0: "You said you have a big day coming. The date isn't moving.",
    nudge1: "Every day you skip is one less before your big day.",
    nudge2: "Picture the photos. Now log your next meal.",
  },
  skin: {
    streak: "You picked clearer skin. Stay steady with today's meal.",
    nudge0: "Steady food helps over time. Log what you eat today.",
    nudge1: "One skipped day won't undo much. Get back to your plan.",
    nudge2: "Back to steady meals today. Start with the next one.",
  },
  prove: {
    streak: "You said you have something to prove. Prove it tonight.",
    nudge0: "You said you had something to prove. They're watching. So are you.",
    nudge1: "The doubters would love it if you quit now.",
    nudge2: "Prove them wrong. Start with today.",
  },
};

const FOCUS_TITLES: Record<Moment, (count: number) => string> = {
  streak: (count) => `Protect your ${count}-day momentum`,
  nudge0: () => "Keep the habit light",
  nudge1: () => "Consistency beats perfection",
  nudge2: () => "Fresh slate, zero catching up",
};

const FOCUS_BODIES: Record<Moment, string> = {
  streak: "Takes 10 seconds—log one meal before the day wraps up.",
  nudge0: "One quick photo or estimate keeps your rhythm going.",
  nudge1: "Missed days happen. Log just your next meal—no catching up needed.",
  nudge2: "Your targets adapt to real life. Snap one meal when you're ready.",
};

const FOCUS_WHY: Record<Motivation, Record<Moment, string>> = {
  health: {
    streak: "For your health: one quick log keeps today counted.",
    nudge0: "For your health: one quick meal log keeps the rhythm alive.",
    nudge1: "Clean reports come from returning, not perfection. Log your next meal.",
    nudge2: "Whenever you're ready for your health goals, start with one meal.",
  },
  family: {
    streak: "For your family: 10 seconds to keep your streak alive.",
    nudge0: "For your family: a 10-second log keeps your momentum steady.",
    nudge1: "Show up for your family today with one simple meal log.",
    nudge2: "Showing up for your family starts fresh with a single meal.",
  },
  confidence: {
    streak: "One quick log today builds tomorrow's confidence.",
    nudge0: "For your confidence: small daily check-ins add up fast.",
    nudge1: "Reset with one meal today—your routine is still right here.",
    nudge2: "Ready when you are—one calm step back into your routine.",
  },
  strength: {
    streak: "Stay steady for your strength—log one meal before bed.",
    nudge0: "For your strength: fuel and log one meal today.",
    nudge1: "Stay consistent with your training—log what fuels you next.",
    nudge2: "One meal back on track builds strength from here.",
  },
  event: {
    streak: "Keep your pace toward your big day—log one meal today.",
    nudge0: "Your big day is still on the calendar—one quick log keeps you on pace.",
    nudge1: "Reset today with one logged meal to stay steady for your big day.",
    nudge2: "Still time before your big day—start fresh with your next meal.",
  },
  skin: {
    streak: "Stay steady for your skin goal—log one meal before bed.",
    nudge0: "Steady, balanced meals add up over time—log one meal today.",
    nudge1: "Reset today with one simple meal from your plan.",
    nudge2: "Ready when you are—start fresh with your next meal.",
  },
  prove: {
    streak: "Keep your promise to yourself—one quick log before midnight.",
    nudge0: "Stay locked in: one meal log today keeps your promise moving.",
    nudge1: "Consistency is the real win. Start again with today's next meal.",
    nudge2: "No guilt, no backlog—just log today's next meal and move forward.",
  },
};

const DAY = DAY_MS;
const MINUTE = 60_000;
/** Meal reminders are scheduled this many days ahead. */
const MEAL_DAYS_AHEAD = 7;
/** Twice in the afternoon, when drinking usually drops off. */
const WATER_MINUTES = [14 * 60, 17 * 60] as const;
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
/** The coach sends the week on Sunday evening, as the week ends. */
const WEEKLY_HOUR = 19;
/** Anti-irritation guard: minimum gap between non-fasting reminders. The daily cap is the user's `maxPerDay`. */
const MIN_SPACING_MS = 90 * MINUTE;
export const MAX_PER_DAY_RANGE = [1, 5] as const;

const KIND_PRIORITY: Record<NotificationKind, number> = {
  trial: 8,
  streak: 7,
  nudge: 6,
  plan: 5,
  weekly: 4,
  prep: 3,
  meal: 2,
  // Below meals, so water never takes a meal's place in the daily cap.
  hydration: 1.5,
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
  maxPerDay: number,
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
      if (chosen.length >= maxPerDay) break;
      const tooClose = chosen.some((existing) => Math.abs(existing.at - candidate.at) < MIN_SPACING_MS);
      if (!tooClose) chosen.push(candidate);
    }
    kept.push(...chosen);
  }

  return kept.sort((a, b) => a.at - b.at);
}

export function planNotifications(input: PlannerInput): PlannedNotification[] {
  const { settings, meals, now } = input;
  if (input.paused) {
    const trial = trialReminder(input.trialEndsAt, now, input.trialDays);
    return trial ? [trial] : [];
  }
  const rollover = clampDayRolloverMinutes(input.rolloverMinutes);
  const shiftMode = isNightShiftRollover(rollover);
  const ramzanMode = input.ramzanMode === true;
  const mealSlots = settings.mealSlots;
  const quietHours = settings.quietHours;
  const planned: PlannedNotification[] = [];
  const today = dayOf(now, rollover);
  const logged = meals.filter(isLogged);
  const lastLog = logged.reduce<number | undefined>((max, m) => (max === undefined || m.createdAt > max ? m.createdAt : max), undefined);
  const streak = getStreak(meals, now, rollover, input.skippedDays);

  const { voice } = input;
  const tone: NudgeTone = voice ? (voice.tone ?? "direct") : "gentle";

  const pushTitle = (moment: Moment, fallback: string) => {
    const nextStreak = streak.current + 1;
    if (tone === "direct" && voice) {
      return DIRECT_TITLES[voice.sex][moment](streak.current);
    }
    if (tone === "balanced") {
      if (moment === "streak" && isMilestone(nextStreak)) {
        return `1 meal to hit a ${nextStreak}-day streak`;
      }
      return FOCUS_TITLES[moment](streak.current);
    }
    if (moment === "streak" && isMilestone(nextStreak)) {
      return `One meal today reaches ${nextStreak} days`;
    }
    return fallback;
  };

  // With several reasons, each message quotes the next one round.
  const pushBody = (moment: Moment, turn: number, fallback: string) => {
    const reasons = voice?.motivations ?? [];
    if (tone === "direct" && voice) {
      if (reasons.length === 0) return fallback;
      return DIRECT_WHY[reasons[turn % reasons.length]][moment];
    }
    if (tone === "balanced") {
      if (reasons.length === 0) return FOCUS_BODIES[moment];
      return FOCUS_WHY[reasons[turn % reasons.length]][moment];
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
    const mealCopy = shiftMode ? MEAL_COPY.shift : MEAL_COPY.normal;
    const consolidatedSlot = selectDayConsolidatedSlot(mealSlots);
    for (let i = 0; i < MEAL_DAYS_AHEAD; i++) {
      const day = addLocalDays(today, i);
      if (day >= quietFrom) break;
      if (ramzanMode) {
        // Pre-dawn Sehri (04:00) & sunset Iftar (19:00), plus non-fasting hydration checkpoints (20:30, 22:30).
        add({
          kind: "meal",
          at: at(day, 4 * 60),
          title: "Sehri",
          body: mealCopy.breakfast.body,
          url: "/app/(add)/manual-meal",
        }, true);
        add({
          kind: "meal",
          at: at(day, 19 * 60),
          title: "Iftar",
          body: mealCopy.dinner.body,
          url: "/app/(add)/manual-meal",
        }, true);
        for (const hydrationMin of [20 * 60 + 30, 22 * 60 + 30]) {
          add({
            kind: "hydration",
            at: at(day, hydrationMin),
            title: "Evening hydration check",
            body: "Sip water and electrolytes between Iftar and Sehri while non-fasting.",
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
        const usual = input.usual?.[slot];
        add({
          kind: "meal",
          at: clockOnWakingDay(day, settings.slotTimes[slot], rollover),
          title: usual ? `Same ${shiftMode ? "meal" : slot} as usual?` : mealCopy[slot].title,
          body: usual ? `${usual.name} · ${formatNumber(usual.calories)} kcal` : mealCopy[slot].body,
          url: "/app/(add)/manual-meal",
          ...(usual ? { usual: { mealId: usual.mealId, slot } } : {}),
        });
      }
    }
  }

  // --- Water ------------------------------------------------------------------
  // Only for a day the app was opened on: planning ahead would nag someone who
  // has gone quiet, when meal reminders already drop to one a day.
  if (
    settings.waterReminders &&
    !ramzanMode &&
    !input.isWaterDone &&
    lastLog !== undefined &&
    today < addLocalDays(dayOf(lastLog, rollover), QUIET_AFTER_DAYS + 1)
  ) {
    for (const minutes of WATER_MINUTES) {
      add({
        kind: "hydration",
        at: clockOnWakingDay(today, minutes, rollover),
        title: "Time for a glass of water",
        body: "Add it in one tap on Today.",
        url: "/app",
      });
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
        title: pushTitle("streak", `Keep your ${streak.current}-day streak`),
        // A different reason each evening the streak is at risk.
        body: pushBody("streak", Math.round(today / DAY), "Log one meal before midnight to keep it going."),
        url: "/app/(add)/manual-meal",
      });
    }
    NUDGE_DAYS.forEach((days, index) => {
      const moment = `nudge${index}` as "nudge0" | "nudge1" | "nudge2";
      add({
        kind: "nudge",
        at: wakingAt(addLocalDays(dayOf(lastLog, rollover), days), NUDGE_HOUR * 60, rollover),
        title: pushTitle(moment, NUDGE_GENTLE[index].title),
        body: pushBody(moment, index, NUDGE_GENTLE[index].body),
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
    const calibrationWeeks = input.hasLifestyleCondition ? 3 : 2;
    const due = input.planUpdatedAt + (calibrating ? CALIBRATION_DAYS : PLAN_CHECK_IN_DAYS) * DAY;
    add({
      kind: "plan",
      at: Math.max(wakingAt(dayOf(due, rollover), morningHour * 60, rollover), due),
      title: calibrating ? "Build your baseline" : "Your weekly check-in is ready",
      body: calibrating
        ? `Weigh in today. Early weigh-ins build the baseline for your Week ${calibrationWeeks} check-in.`
        : "Weigh in and your plan updates itself.",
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
        title: "Grab a measuring tape",
        body: "Two minutes of measuring makes your body-fat estimate much sharper.",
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
        title: "Tonight's prep",
        body: tasks.join(" · "),
        url: "/app/(mealPlan)/prep",
      });
    }
  }

  // --- Weekly report ----------------------------------------------------------
  // Sunday evening, from the coach, with the week's numbers in it. A night
  // shift gets it at the wake-up afternoon instead, like its other check-ins.
  if (settings.weeklyReport && lastLog !== undefined && now - lastLog < WEEKLY_ACTIVE_DAYS * DAY) {
    const weeklyMinutes = (shiftMode ? morningHour : WEEKLY_HOUR) * 60;
    let sunday = addLocalDays(today, (7 - new Date(today).getDay()) % 7);
    if (wakingAt(sunday, weeklyMinutes, rollover) <= now) sunday = addLocalDays(sunday, 7);
    const week = input.weekly;
    add({
      kind: "weekly",
      at: wakingAt(sunday, weeklyMinutes, rollover),
      title: "Your week in review",
      body:
        week && week.daysLogged > 0 && week.avgCalories !== undefined && week.avgProtein !== undefined
          ? `${week.daysLogged} of ${week.daysElapsed ?? 7} days logged · ${formatInteger(week.avgCalories)} kcal and ${Math.round(week.avgProtein)} g protein a day. Tap for your week.`
          : "See how last week went and what to aim for next.",
      url: "/app/(home)/weekly-report",
    });
  }

  const muted = settings.mutedKinds;
  const maxPerDay = Math.min(MAX_PER_DAY_RANGE[1], Math.max(MAX_PER_DAY_RANGE[0], Math.round(settings.maxPerDay)));
  const limited = applyDailyBudgetAndSpacing(
    planned.filter((n) => muted[n.kind] === undefined),
    rollover,
    ramzanMode,
    maxPerDay,
  );
  // A promise, not a nudge: outside the daily cap, never muted.
  const trial = trialReminder(input.trialEndsAt, now, input.trialDays);
  return trial ? [...limited, trial].sort((a, b) => a.at - b.at) : limited;
}

/** Days before a trial ends that the reminder goes out, at 10 AM. */
const TRIAL_REMINDER_DAYS = 2;
const TRIAL_REMINDER_HOUR = 10;

function trialLabel(trialDays: number | undefined): string {
  if (trialDays === 7) return "free week";
  if (trialDays === 14) return "2-week free trial";
  if (trialDays !== undefined && trialDays > 0) return `${trialDays}-day free trial`;
  return "free trial";
}

/** The "trial ends in 2 days" reminder, or nothing when its time has passed. */
export function trialReminder(
  trialEndsAt: number | undefined,
  now: number,
  trialDays?: number,
): PlannedNotification | undefined {
  if (trialEndsAt === undefined || trialEndsAt <= now) return undefined;
  const day = addLocalDays(new Date(trialEndsAt).setHours(0, 0, 0, 0), -TRIAL_REMINDER_DAYS);
  const when = at(day, TRIAL_REMINDER_HOUR * 60);
  if (when <= now) return undefined;
  return {
    id: `trial:${day}`,
    kind: "trial",
    at: when,
    title: `Your ${trialLabel(trialDays)} ends in 2 days`,
    body: "After that, Ripe Pro renews. To stop it, cancel any time before then in your store's subscriptions.",
    url: "/app/(settings)/pro",
  };
}

/**
 * Derives the motivational notification voice from the user's profile and chosen
 * tone.
 */
export function resolveNotificationVoice(
  data?: Pick<ProfileData, "sex" | "motivations">,
  tone: NudgeTone = "direct",
): NotificationVoice | undefined {
  if (!data) {
    return undefined;
  }
  return { tone, sex: data.sex, motivations: data.motivations ?? [] };
}
