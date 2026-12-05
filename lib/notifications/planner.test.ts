import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_SETTINGS, planNotifications, type PlannerInput } from "./planner";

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
  const voiced = plan({ meals: [meal(1, 9)], voice: { sex: "male", motivation: "family" } }).filter(
    (n) => n.kind === "nudge",
  );
  assert.deepEqual(
    voiced.map((n) => [n.title, n.body]),
    [0, 1, 2].map((i) => [`notifications.push.male.nudge${i}`, `notifications.why.family.nudge${i}`]),
  );
  const plain = plan({ meals: [meal(1, 9)] }).filter((n) => n.kind === "nudge");
  assert.equal(plain[0].title, "notifications.nudge.0.title");
});
