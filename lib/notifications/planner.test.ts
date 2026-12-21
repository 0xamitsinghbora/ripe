import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_SETTINGS,
  planNotifications,
  resolveNotificationVoice,
  trialReminder,
  type PlannerInput,
} from "./planner";

// Thursday 2026-07-02, 12:30 local.
const now = new Date(2026, 6, 2, 12, 30).getTime();
const DAY = 24 * 60 * 60 * 1000;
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
    ["Time to log lunch", "Log your dinner"],
  );
});

void test("a meal tagged as lunch covers lunch at any hour", () => {
  const meals = plan({ meals: [meal(0, 10, "lunch")] }).filter(
    (n) => n.kind === "meal" && new Date(n.at).getDate() === new Date(now).getDate(),
  );
  assert.deepEqual(meals.map((n) => n.title), ["Log your dinner"]);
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

void test("weekly report on the coming Sunday at 7 pm", () => {
  const n = plan({ meals: [meal(0, 9)] }).find((x) => x.kind === "weekly");
  assert.ok(n);
  const d = new Date(n.at);
  assert.equal(d.getDay(), 0);
  assert.equal(d.getHours(), 19);
  assert.equal(n.body, "See how last week went and what to aim for next.");
});

void test("weekly report carries the week's numbers when there are some", () => {
  const n = plan({
    meals: [meal(0, 9)],
    weekly: { daysLogged: 5, avgCalories: 1560.4, avgProtein: 71.2 },
  }).find((x) => x.kind === "weekly");
  assert.ok(n);
  assert.equal(n.body, "5 of 7 days logged · 1,560 kcal and 71 g protein a day. Tap for your week.");
});

void test("settings switch kinds off", () => {
  const all = plan({
    meals: [meal(1, 12), meal(2, 12)],
    settings: { ...DEFAULT_SETTINGS, mealReminders: false, waterReminders: false, nudges: false, weeklyReport: false },
  });
  assert.deepEqual(all, []);
});

void test("until the first weigh-ins, the plan asks sooner to build the Week 2/3 baseline", () => {
  const n = plan({ meals: [meal(0, 9)], planUpdatedAt: now, isCalibrating: true }).find((x) => x.kind === "plan");
  assert.ok(n);
  assert.equal(n.title, "Build your baseline");
  assert.match(n.body, /Week 2 check-in/);
  assert.ok(n.at - now <= 2 * DAY + DAY / 2);

  const pcos = plan({
    meals: [meal(0, 9)],
    planUpdatedAt: now,
    isCalibrating: true,
    hasLifestyleCondition: true,
  }).find((x) => x.kind === "plan");
  assert.ok(pcos);
  assert.match(pcos.body, /Week 3 check-in/);
});

void test("a voice swaps nudges for tough-love copy by sex and reason", () => {
  const voiced = plan({ meals: [meal(1, 9)], voice: { sex: "male", motivations: ["family"] } }).filter(
    (n) => n.kind === "nudge",
  );
  assert.deepEqual(
    voiced.map((n) => [n.title, n.body]),
    [
      ["Is that what your bloodline is capable of?", "You said you're doing this for your family. They're still counting on you."],
      ["Your ancestors survived far worse than a diet.", "The people you love want you around for a long time. Log a meal."],
      ["Men finish what they start. Do you?", "Do it for them. Start with the next meal."],
    ],
  );
  const plain = plan({ meals: [meal(1, 9)] }).filter((n) => n.kind === "nudge");
  assert.equal(plain[0].title, "Pick up where you left off");
});

void test("with several reasons, the nudges take turns quoting them", () => {
  const voiced = plan({
    meals: [meal(1, 9)],
    voice: { sex: "female", motivations: ["health", "event"] },
  }).filter((n) => n.kind === "nudge");
  assert.deepEqual(
    voiced.map((n) => n.body),
    [
      "You said you want clean reports. They start with today's next meal.",
      "Every day you skip is one less before your big day.",
      "Your health didn't take a break. Neither should you.",
    ],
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
  assert.equal(streak.title, "2 days. You're really going to break it now?");
  assert.equal(streak.body, "Log one meal before midnight to keep it going.");
  assert.deepEqual(
    nudges.map((n) => [n.title, n.body]),
    [
      ["Is that what your bloodline is capable of?", "One logged meal today keeps your plan accurate."],
      ["Your ancestors survived far worse than a diet.", "Log a meal or weigh in, and it adjusts to how you're really doing."],
      ["Men finish what they start. Do you?", "Your targets are waiting. Start with today's next meal."],
    ],
  );

  const female = plan({
    meals: [meal(1, 12), meal(2, 12)],
    voice: resolveNotificationVoice({ sex: "female" }),
  });
  const femaleStreak = female.find((n) => n.kind === "streak");
  assert.ok(femaleStreak);
  assert.equal(femaleStreak.title, "2 days. Don't hand it back now.");
  assert.deepEqual(
    female.filter((n) => n.kind === "nudge").map((n) => n.title),
    [
      "You didn't start this to stop at day one.",
      "The women before you were stronger than an excuse.",
      "She's still in there. Go get her.",
    ],
  );

  assert.equal(resolveNotificationVoice(undefined), undefined);
});

void test("prep reminders go out at 21:00 on each evening with something to soak", () => {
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

void test("night-shift rollover adapts meal labels and aligns calibration/weekly to wake time", () => {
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

  // Lunch & dinner copy should use night-shift label copy.
  const mealNotifs = planned.filter((n) => n.kind === "meal");
  assert.ok(mealNotifs.length > 0);
  assert.ok(mealNotifs.some((n) => n.title === "Time for your mid-shift meal" || n.title === "Log your pre-sleep meal"));

  // Calibration & weekly reminders fire around wake-up afternoon (06:00 AM + 10h = 16:00), not 09:00 AM sleep.
  const calibrate = planned.find((n) => n.kind === "plan");
  assert.ok(calibrate);
  assert.equal(new Date(calibrate.at).getHours(), 16);
  const weekly = planned.find((n) => n.kind === "weekly");
  assert.ok(weekly);
  assert.equal(new Date(weekly.at).getHours(), 16);
});

void test("Ramzan mode shifts hydration & meal pings outside fasting hours (05:00-18:30 silent)", () => {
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
  assert.equal(streak.title, "1 meal to hit a 7-day streak");
  assert.deepEqual(
    nudges.map((n) => n.title),
    ["Keep the habit light", "Consistency beats perfection", "Fresh slate, zero catching up"],
  );
  assert.deepEqual(
    nudges.map((n) => n.body),
    [
      "For your health: one quick meal log keeps the rhythm alive.",
      "Stay consistent with your training—log what fuels you next.",
      "Whenever you're ready for your health goals, start with one meal.",
    ],
  );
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
  assert.ok(tomorrowMorning.every((n) => n.title === "Time to log lunch"));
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
  assert.equal(day1Meals[0].title, "Time to log lunch");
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
  assert.equal(todayItems.some((n) => n.title === "Breakfast?"), false);
  const streak = todayItems.find((n) => n.kind === "streak");
  assert.ok(streak);
  assert.equal(new Date(streak.at).getHours(), 19);
  assert.equal(new Date(streak.at).getMinutes(), 45);
});

void test("daily cap and minimum spacing drop overlapping lower-priority meal pings", () => {
  // Sunday 2026-07-05, 07:00: breakfast is 08:30, lunch 13:00, the weekly report
  // 19:00, dinner 19:30 (30 min after it), streak 20:30, prep 21:00 (30 min after it).
  const sunday = new Date(2026, 6, 5, 7, 0).getTime();
  const sundayMidnight = new Date(2026, 6, 5, 0, 0).getTime();
  const planned = plan({
    now: sunday,
    meals: [
      { status: "done", createdAt: sunday - DAY, mealType: "lunch" },
      { status: "done", createdAt: sunday - 2 * DAY, mealType: "lunch" },
    ],
    prep: [{ day: sundayMidnight, tasks: ["Soak Rajma"] }],
  });
  const sundayEnd = sundayMidnight + DAY;
  const sundayItems = planned.filter((n) => n.at < sundayEnd);
  assert.ok(sundayItems.length <= 3);
  assert.ok(sundayItems.some((n) => n.kind === "streak"));
  assert.ok(sundayItems.some((n) => n.kind === "weekly"));
  // Dinner (19:30) collided with the weekly report (19:00), prep (21:00) with the streak (20:30).
  assert.equal(sundayItems.some((n) => n.title === "Log your dinner"), false);
  assert.equal(sundayItems.some((n) => n.kind === "prep"), false);
  for (let i = 1; i < sundayItems.length; i++) {
    assert.ok(sundayItems[i].at - sundayItems[i - 1].at >= 90 * 60_000);
  }
});

const busyWeek = {
  meals: [meal(1, 8, "breakfast"), meal(1, 13, "lunch"), meal(1, 20, "dinner")],
  prep: [{ day: on(0, 0), tasks: ["Soak rajma"] }],
};
const perDay = (list: { at: number }[]) => {
  const counts = new Map<number, number>();
  for (const n of list) {
    const d = new Date(n.at).setHours(0, 0, 0, 0);
    counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  return Math.max(0, ...counts.values());
};

void test("cap and mutes: never sends more than maxPerDay in a day", () => {
  const loose = plan({ ...busyWeek, settings: { ...DEFAULT_SETTINGS, maxPerDay: 5 } });
  assert.ok(perDay(loose) > 1, `setup must plan several a day, got ${perDay(loose)}`);
  for (const maxPerDay of [1, 2, 3]) {
    const out = plan({ ...busyWeek, settings: { ...DEFAULT_SETTINGS, maxPerDay } });
    assert.ok(perDay(out) <= maxPerDay, `max ${maxPerDay}: ${perDay(out)}`);
  }
});

void test("cap and mutes: clamps a stored cap to 1 to 5", () => {
  const zero = plan({ ...busyWeek, settings: { ...DEFAULT_SETTINGS, maxPerDay: 0 } });
  assert.ok(perDay(zero) <= 1);
});

void test("cap and mutes: leaves out muted kinds", () => {
  const all = plan({ ...busyWeek, settings: { ...DEFAULT_SETTINGS, maxPerDay: 5 } });
  const kind = all[0]?.kind;
  assert.ok(kind, "expected at least one reminder");
  const muted = plan({ ...busyWeek, settings: { ...DEFAULT_SETTINGS, maxPerDay: 5, mutedKinds: { [kind]: now } } });
  assert.ok(!muted.some((n) => n.kind === kind));
});

void test("trial: a reminder 2 days before the trial ends, at 10 AM", () => {
  const ends = new Date(2026, 6, 9, 18, 0).getTime();
  const out = plan({ trialEndsAt: ends });
  const trial = out.find((n) => n.kind === "trial");
  assert.ok(trial);
  assert.equal(new Date(trial.at).getDate(), 7);
  assert.equal(new Date(trial.at).getHours(), 10);
  assert.equal(trial.title, "Your free trial ends in 2 days");
  assert.equal(trial.url, "/app/(settings)/pro");

  assert.equal(trialReminder(ends, now, 14)?.title, "Your 2-week free trial ends in 2 days");
  assert.equal(trialReminder(ends, now, 7)?.title, "Your free week ends in 2 days");
  assert.equal(trialReminder(ends, now, 30)?.title, "Your 30-day free trial ends in 2 days");
});

void test("trial: nothing once the reminder time has passed, or without a trial", () => {
  assert.equal(trialReminder(new Date(2026, 6, 3, 9).getTime(), now), undefined);
  assert.equal(trialReminder(undefined, now), undefined);
  assert.equal(trialReminder(now - DAY, now), undefined);
});

void test("trial: outside the daily cap and never muted", () => {
  const ends = new Date(2026, 6, 9, 18, 0).getTime();
  const out = plan({
    trialEndsAt: ends,
    settings: { ...DEFAULT_SETTINGS, maxPerDay: 1, mutedKinds: { trial: now } },
    meals: [meal(1, 8, "breakfast"), meal(1, 13, "lunch")],
  });
  assert.ok(out.some((n) => n.kind === "trial"));
});

void test("pause: no reminders while the plan is paused, except the trial one", () => {
  const ends = new Date(2026, 6, 9, 18, 0).getTime();
  assert.ok(plan({ ...busyWeek }).length > 0);
  const out = plan({ ...busyWeek, paused: true, trialEndsAt: ends });
  assert.deepEqual(out.map((n) => n.kind), ["trial"]);
  assert.deepEqual(plan({ ...busyWeek, paused: true }), []);
});

void test("water reminders go out at 2 and 5 PM, and not once today's goal is met", () => {
  // Every meal slot off, so the daily cap has room.
  const settings = { ...DEFAULT_SETTINGS, mealReminders: false };
  const water = (patch: Partial<PlannerInput>) =>
    plan({ settings, meals: [meal(0, 9)], ...patch }).filter((n) => n.kind === "hydration");
  const hours = water({}).map((n) => new Date(n.at).getHours());
  assert.deepEqual(hours, [14, 17]);
  assert.deepEqual(water({ isWaterDone: true }), []);
  assert.deepEqual(water({ meals: [meal(3, 9)] }), []);
  assert.deepEqual(water({ settings: { ...settings, waterReminders: false } }), []);
});

void test("water never takes a meal's place in the daily cap", () => {
  const mealsToday = (waterReminders: boolean) =>
    plan({ meals: [meal(1, 9)], settings: { ...DEFAULT_SETTINGS, waterReminders, maxPerDay: 2 } })
      .filter((n) => n.kind === "meal" && new Date(n.at).getDate() === new Date(now).getDate())
      .map((n) => n.title);
  assert.deepEqual(mealsToday(true), mealsToday(false));
  assert.equal(mealsToday(true).length, 2);
});

test("planNotifications: a meal reminder offers the usual meal for its slot", () => {
  const planned = plan({
    meals: [meal(0, 8, "breakfast")],
    usual: { dinner: { mealId: "m1", name: "Dal and rotis", calories: 1445 } },
  }).filter((n) => n.kind === "meal" && n.at < now + DAY / 2);
  const dinner = planned.find((n) => n.usual);
  assert.deepEqual([dinner?.title, dinner?.body], ["Same dinner as usual?", "Dal and rotis · 1,445 kcal"]);
  assert.deepEqual(dinner?.usual, { mealId: "m1", slot: "dinner" });
  assert.ok(planned.some((n) => !n.usual && n.title === "Time to log lunch"));
});
