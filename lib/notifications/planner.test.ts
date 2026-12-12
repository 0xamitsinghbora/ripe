import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_SETTINGS,
  planNotifications,
  resolveNotificationVoice,
  type PlannerInput,
} from "./planner";
import en from "@/lib/i18n/translations/en.json";

// Thursday 2026-07-02, 12:30 local.
const now = new Date(2026, 6, 2, 12, 30).getTime();
const DAY = 24 * 60 * 60 * 1000;
const t = (key: string) => key;
const on = (daysAgo: number, hour: number) => {
  const d = new Date(now);
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 0, 0, 0);
  return d.getTime();
};
const meal = (daysAgo: number, hour: number, mealType?: "breakfast" | "lunch" | "dinner") => ({
  status: "done" as const,
  createdAt: on(daysAgo, hour),
  mealType,
});

const plan = (patch: Partial<PlannerInput>) =>
  planNotifications({
    settings: DEFAULT_SETTINGS,
    meals: [],
    now,
    weekStartsOn: 1,
    wantsTape: false,
    t,
    ...patch,
  });

void test("nothing is planned before the first log", () => {
  assert.deepEqual(plan({}), []);
});

void test("today's logged slots and past slots get no reminder", () => {
  const meals = plan({ meals: [meal(0, 9)] }).filter((n) => n.kind === "meal");
  const today = meals.filter((n) => new Date(n.at).getDate() === new Date(now).getDate());
  // Breakfast logged, lunch at 13:00 still ahead, dinner ahead.
  assert.deepEqual(
    today.map((n) => n.title),
    ["notifications.meal.lunch.title", "notifications.meal.dinner.title"],
  );
});

void test("a meal tagged as lunch covers lunch at any hour", () => {
  const meals = plan({ meals: [meal(0, 10, "lunch")] }).filter(
    (n) => n.kind === "meal" && new Date(n.at).getDate() === new Date(now).getDate(),
  );
  assert.deepEqual(meals.map((n) => n.title), ["notifications.meal.dinner.title"]);
});

void test("meal reminders stop a few days after the last log", () => {
  const meals = plan({ meals: [meal(0, 9)] }).filter((n) => n.kind === "meal");
  const lastDay = Math.max(...meals.map((n) => n.at));
  assert.ok(lastDay < now + 4 * DAY);
});

void test("streak at risk tonight when today is empty", () => {
  const n = plan({ meals: [meal(1, 12), meal(2, 12)] }).find((x) => x.kind === "streak");
  assert.ok(n);
  assert.equal(new Date(n.at).getHours(), 20);
});

void test("no streak nudge once today is logged", () => {
  assert.equal(plan({ meals: [meal(0, 9), meal(1, 12)] }).some((x) => x.kind === "streak"), false);
});

void test("come-back nudges are anchored to the last log", () => {
  const a = plan({ meals: [meal(1, 12)] }).filter((x) => x.kind === "nudge");
  const b = plan({ meals: [meal(1, 12)], now: now + 3 * 60 * 60 * 1000 }).filter((x) => x.kind === "nudge");
  assert.equal(a.length, 3);
  assert.deepEqual(a.map((x) => x.id), b.map((x) => x.id));
});

void test("plan check-in fires the morning it's due, never when overdue", () => {
  const due = plan({ meals: [meal(0, 9)], planUpdatedAt: now - 5 * DAY }).find((x) => x.kind === "plan");
  assert.ok(due);
  assert.equal(due.at, Math.max(new Date(now + 2 * DAY).setHours(9, 0, 0, 0), now + 2 * DAY));
  assert.equal(plan({ meals: [meal(0, 9)], planUpdatedAt: now - 8 * DAY }).some((x) => x.kind === "plan"), false);
});

void test("tape reminder only when it would help", () => {
  const input = { meals: [meal(0, 9)], phaseStartedAt: now - DAY };
  assert.equal(plan(input).some((x) => x.kind === "tape"), false);
  assert.equal(plan({ ...input, wantsTape: true }).some((x) => x.kind === "tape"), true);
});

void test("weekly report on the next first day of the week at 9", () => {
  const n = plan({ meals: [meal(0, 9)] }).find((x) => x.kind === "weekly");
  assert.ok(n);
  const d = new Date(n.at);
  assert.equal(d.getDay(), 1);
  assert.equal(d.getHours(), 9);
});

void test("settings switch kinds off", () => {
  const all = plan({
    meals: [meal(1, 12), meal(2, 12)],
    settings: { ...DEFAULT_SETTINGS, mealReminders: false, nudges: false, weeklyReport: false },
  });
  assert.deepEqual(all, []);
});

void test("until the first weigh-ins, the plan asks sooner to lock in the date", () => {
  const n = plan({ meals: [meal(0, 9)], planUpdatedAt: now, isCalibrating: true }).find((x) => x.kind === "plan");
  assert.ok(n);
  assert.equal(n.title, "notifications.calibrate.title");
  assert.ok(n.at - now <= 2 * DAY + DAY / 2);
});

void test("a voice swaps nudges for tough-love copy by sex and reason", () => {
  const voiced = plan({ meals: [meal(1, 9)], voice: { sex: "male", motivations: ["family"] } }).filter(
    (n) => n.kind === "nudge",
  );
  assert.deepEqual(
    voiced.map((n) => [n.title, n.body]),
    [0, 1, 2].map((i) => [`notifications.push.male.nudge${i}`, `notifications.why.family.nudge${i}`]),
  );
  const plain = plan({ meals: [meal(1, 9)] }).filter((n) => n.kind === "nudge");
  assert.equal(plain[0].title, "notifications.nudge.0.title");
});

void test("with several reasons, the nudges take turns quoting them", () => {
  const voiced = plan({
    meals: [meal(1, 9)],
    voice: { sex: "female", motivations: ["health", "event"] },
  }).filter((n) => n.kind === "nudge");
  assert.deepEqual(
    voiced.map((n) => n.body),
    ["notifications.why.health.nudge0", "notifications.why.event.nudge1", "notifications.why.health.nudge2"],
  );
});

void test("gender-based motivation works for streak and nudges even without saved reasons", () => {
  const male = plan({
    meals: [meal(1, 12), meal(2, 12)],
    voice: resolveNotificationVoice({ sex: "male" }),
  });
  const streak = male.find((n) => n.kind === "streak");
  const nudges = male.filter((n) => n.kind === "nudge");
  assert.ok(streak);
  assert.equal(streak.title, "notifications.push.male.streak");
  assert.equal(streak.body, "notifications.streak.body");
  assert.deepEqual(
    nudges.map((n) => [n.title, n.body]),
    [0, 1, 2].map((i) => [`notifications.push.male.nudge${i}`, `notifications.nudge.${i}.body`]),
  );

  const female = plan({
    meals: [meal(1, 12), meal(2, 12)],
    voice: resolveNotificationVoice({ sex: "female" }),
  });
  const femaleStreak = female.find((n) => n.kind === "streak");
  assert.ok(femaleStreak);
  assert.equal(femaleStreak.title, "notifications.push.female.streak");
  assert.deepEqual(
    female.filter((n) => n.kind === "nudge").map((n) => n.title),
    ["notifications.push.female.nudge0", "notifications.push.female.nudge1", "notifications.push.female.nudge2"],
  );

  assert.equal(resolveNotificationVoice(undefined), undefined);
  assert.equal(resolveNotificationVoice({ sex: "female", safety: ["pregnant"] }), undefined);
  assert.equal(resolveNotificationVoice({ sex: "male", safety: ["eating_disorder"] }), undefined);
});

void test("en.json includes gender-specific motivational copy for both sexes", () => {
  assert.equal(en.notifications.push.male.nudge0, "Is that what your bloodline is capable of?");
  for (const sex of ["male", "female"] as const) {
    for (const moment of ["streak", "nudge0", "nudge1", "nudge2"] as const) {
      assert.equal(typeof en.notifications.push[sex][moment], "string");
      assert.ok(en.notifications.push[sex][moment].length > 0);
    }
  }
});

void test("prep reminders go out at 21:00 on each evening with something to soak (ISS-071)", () => {
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(0, 0, 0, 0);
  const prep = [
    { day: tomorrow.getTime(), tasks: ["Soak Rajma", "Set curd"] },
    { day: tomorrow.getTime() + DAY, tasks: [] },
  ];
  const reminders = plan({ prep }).filter((n) => n.kind === "prep");
  assert.equal(reminders.length, 1);
  assert.equal(new Date(reminders[0].at).getHours(), 21);
  assert.equal(reminders[0].body, "Soak Rajma · Set curd");
  assert.equal(reminders[0].url, "/app/(mealPlan)/prep");
  const custom = plan({ prep, settings: { ...DEFAULT_SETTINGS, prepTime: 20 * 60 } }).filter((n) => n.kind === "prep");
  assert.equal(new Date(custom[0].at).getHours(), 20);
  assert.deepEqual(
    plan({ prep, settings: { ...DEFAULT_SETTINGS, prepReminders: false } }).filter((n) => n.kind === "prep"),
    [],
  );
});

void test("TC-X-08 (IN-12): night-shift rollover adapts meal labels and aligns calibration/weekly to wake time", () => {
  const ROLLOVER = 6 * 60;
  // Evaluate at 02:30 AM of the next calendar date (still inside "today" waking day with 06:00 AM rollover).
  const shiftEvalNow = new Date(2026, 6, 7, 2, 30).getTime();
  // Logged Meal 1 (16:30) during the active waking day.
  const wakeMealAt = new Date(2026, 6, 6, 16, 30).getTime();
  const planned = plan({
    now: shiftEvalNow,
    rolloverMinutes: ROLLOVER,
    meals: [{ status: "done", createdAt: wakeMealAt, mealType: "breakfast" }],
    planUpdatedAt: new Date(2026, 6, 6, 15, 0).getTime(),
    isCalibrating: true,
    settings: {
      ...DEFAULT_SETTINGS,
      slotTimes: { breakfast: 16 * 60 + 30, lunch: 21 * 60 + 30, dinner: 2 * 60 + 30 },
    },
  });

  // Lunch & dinner copy should use night-shift label keys.
  const mealNotifs = planned.filter((n) => n.kind === "meal");
  assert.ok(mealNotifs.length > 0);
  assert.ok(mealNotifs.some((n) => n.title.startsWith("notifications.meal.shift.")));

  // Calibration & weekly reminders fire around wake-up afternoon (06:00 AM + 10h = 16:00), not 09:00 AM sleep.
  const calibrate = planned.find((n) => n.kind === "plan");
  assert.ok(calibrate);
  assert.equal(new Date(calibrate.at).getHours(), 16);
  const weekly = planned.find((n) => n.kind === "weekly");
  assert.ok(weekly);
  assert.equal(new Date(weekly.at).getHours(), 16);
});

void test("TC-X-11 (ISS-092): Ramzan mode shifts hydration & meal pings outside fasting hours (05:00-18:30 silent)", () => {
  const start = new Date(2026, 6, 7, 10, 0).getTime();
  const planned = plan({
    now: start,
    ramzanMode: true,
    meals: [{ status: "done", createdAt: new Date(2026, 6, 7, 4, 5).getTime(), mealType: "breakfast" }],
  });
  const hydration = planned.filter((n) => n.kind === "hydration");
  const mealPings = planned.filter((n) => n.kind === "meal");
  assert.ok(hydration.length >= 2);
  assert.ok(mealPings.length >= 2);
  for (const n of [...hydration, ...mealPings]) {
    const h = new Date(n.at).getHours();
    assert.ok(h >= 19 || h <= 4, `Unexpected daytime fasting ping at ${h}:00 (${n.kind})`);
  }
});

void test("balanced focus tone uses motivation-linked focus copy and celebrates approaching milestones", () => {
  const sixDayMeals = [1, 2, 3, 4, 5, 6].map((d) => meal(d, 12));
  const voice = resolveNotificationVoice({ sex: "male", motivations: ["health", "strength"] }, "balanced");
  assert.ok(voice);
  const planned = plan({ meals: sixDayMeals, voice });
  const streak = planned.find((n) => n.kind === "streak");
  const nudges = planned.filter((n) => n.kind === "nudge");
  assert.ok(streak);
  assert.equal(streak.title, "notifications.focus.milestone");
  assert.deepEqual(
    nudges.map((n) => n.title),
    ["notifications.focus.nudge0", "notifications.focus.nudge1", "notifications.focus.nudge2"],
  );
  assert.deepEqual(
    nudges.map((n) => n.body),
    ["notifications.focusWhy.health.nudge0", "notifications.focusWhy.strength.nudge1", "notifications.focusWhy.health.nudge2"],
  );

  // Protected users stay on gentle copy even when balanced or direct is requested.
  assert.equal(resolveNotificationVoice({ sex: "female", safety: ["pregnant"] }, "balanced"), undefined);
  assert.equal(resolveNotificationVoice({ sex: "male", safety: ["eating_disorder"] }, "direct"), undefined);
});

void test("per-slot toggles skip disabled meal reminders", () => {
  const tomorrowMorning = plan({
    meals: [meal(0, 9)],
    settings: {
      ...DEFAULT_SETTINGS,
      mealSlots: { breakfast: false, lunch: true, dinner: false },
    },
  }).filter((n) => n.kind === "meal");
  assert.ok(tomorrowMorning.length > 0);
  assert.ok(tomorrowMorning.every((n) => n.title === "notifications.meal.lunch.title"));
});

void test("idle follow-up day sends at most one meal reminder and stops before day-2 nudge", () => {
  const planned = plan({
    now: new Date(2026, 6, 2, 7, 0).getTime(),
    meals: [meal(0, 6)],
    settings: { ...DEFAULT_SETTINGS, weeklyReport: false },
  });
  const day1 = new Date(2026, 6, 3, 0, 0).getTime();
  const day2 = new Date(2026, 6, 4, 0, 0).getTime();
  const day1Meals = planned.filter((n) => n.kind === "meal" && n.at >= day1 && n.at < day2);
  const day2Meals = planned.filter((n) => n.kind === "meal" && n.at >= day2);
  const day2Nudge = planned.find((n) => n.kind === "nudge" && n.at >= day2 && n.at < day2 + DAY);
  assert.equal(day1Meals.length, 1);
  assert.equal(day1Meals[0].title, "notifications.meal.lunch.title");
  assert.equal(day2Meals.length, 0);
  assert.ok(day2Nudge);
});

void test("quiet hours suppress sleep-time pings and pull streak reminder earlier", () => {
  const earlyNow = new Date(2026, 6, 2, 6, 0).getTime();
  const planned = plan({
    now: earlyNow,
    meals: [meal(1, 12), meal(2, 12)],
    settings: {
      ...DEFAULT_SETTINGS,
      slotTimes: { breakfast: 6 * 60 + 30, lunch: 13 * 60, dinner: 22 * 60 + 30 },
      prepTime: 23 * 60,
      quietHours: { enabled: true, start: 20 * 60, end: 7 * 60 },
    },
    prep: [{ day: new Date(2026, 6, 2, 0, 0).getTime(), tasks: ["Soak Rajma"] }],
  });
  const todayEnd = new Date(2026, 6, 3, 0, 0).getTime();
  const todayItems = planned.filter((n) => n.at < todayEnd);
  assert.equal(todayItems.some((n) => n.kind === "prep"), false);
  assert.equal(todayItems.some((n) => n.title === "notifications.meal.breakfast.title"), false);
  const streak = todayItems.find((n) => n.kind === "streak");
  assert.ok(streak);
  assert.equal(new Date(streak.at).getHours(), 19);
  assert.equal(new Date(streak.at).getMinutes(), 45);
});

void test("daily cap and minimum spacing drop overlapping lower-priority meal pings", () => {
  // Monday 2026-07-06, 07:00: weekly report is 09:00, breakfast is 08:30 (30 min gap),
  // lunch is 13:00, dinner is 19:30, streak is 20:30 (60 min gap), prep is 21:00 (30 min gap).
  const monday = new Date(2026, 6, 6, 7, 0).getTime();
  const mondayMidnight = new Date(2026, 6, 6, 0, 0).getTime();
  const planned = plan({
    now: monday,
    meals: [
      { status: "done", createdAt: monday - DAY, mealType: "lunch" },
      { status: "done", createdAt: monday - 2 * DAY, mealType: "lunch" },
    ],
    prep: [{ day: mondayMidnight, tasks: ["Soak Rajma"] }],
  });
  const mondayEnd = mondayMidnight + DAY;
  const mondayItems = planned.filter((n) => n.at < mondayEnd);
  assert.ok(mondayItems.length <= 3);
  assert.ok(mondayItems.some((n) => n.kind === "streak"));
  assert.ok(mondayItems.some((n) => n.kind === "weekly"));
  // Breakfast (08:30) and dinner (19:30) collided with weekly (09:00) and streak (20:30).
  assert.equal(mondayItems.some((n) => n.title === "notifications.meal.breakfast.title"), false);
  assert.equal(mondayItems.some((n) => n.title === "notifications.meal.dinner.title"), false);
  for (let i = 1; i < mondayItems.length; i++) {
    assert.ok(mondayItems[i].at - mondayItems[i - 1].at >= 90 * 60_000);
  }
});

void test("en.json includes balanced focus copy for all motivations", () => {
  for (const key of ["streak", "milestone", "streakBody", "nudge0", "nudge0Body", "nudge1", "nudge1Body", "nudge2", "nudge2Body"] as const) {
    assert.equal(typeof en.notifications.focus[key], "string");
    assert.ok(en.notifications.focus[key].length > 0);
  }
  for (const motivation of ["health", "family", "confidence", "strength", "event", "prove"] as const) {
    for (const moment of ["streak", "nudge0", "nudge1", "nudge2"] as const) {
      assert.equal(typeof en.notifications.focusWhy[motivation][moment], "string");
      assert.ok(en.notifications.focusWhy[motivation][moment].length > 0);
    }
  }
});
