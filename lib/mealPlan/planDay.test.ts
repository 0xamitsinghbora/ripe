import assert from "node:assert/strict";
import { test } from "node:test";
import type { DietPlan, DietPlanMeal, PlanDayLog, PlanWeekDay } from "@/shared/plans";
import { dayKey, dietOfDay, parsePlanDayRef, planDayAt, planDayFor, replacePlanMeal, weeklyConsistency, withVratDate } from "./planDay";
import { AISLE_ORDER, aisleOf, buildShoppingList, formatGrams } from "./shoppingList";

const meal = (id: string, name: string, grams: number, protein = 20): DietPlanMeal => ({
  id,
  name,
  foods: [{ name, grams, macros: { protein, fat: 10, carbs: 30 }, calories: protein * 4 + 90 + 120 }],
  totalCalories: protein * 4 + 90 + 120,
  totalMacros: { protein, fat: 10, carbs: 30 },
});

// 2026-11-29 is a Sunday.
const sunday = new Date(2026, 10, 29, 9);
const monday = new Date(2026, 10, 30, 9);

const totals = { totalCalories: 1000, totalMacros: { protein: 60, fat: 30, carbs: 90 } };
/** A meat day's meals, with ids unique to the weekday like the engine's. */
const meatDay = (w: number): PlanWeekDay => ({
  meals: [meal(`b${w}`, "Egg Bhurji", 200), meal(`l${w}`, "Chicken Curry", 250), meal(`d${w}`, "Dal", 300)],
  ...totals,
});
const vegDay = (w: number): PlanWeekDay => ({
  meals: [meal(`vb${w}`, "Poha", 200), meal(`vl${w}`, "Paneer Curry", 250), meal(`vd${w}`, "Dal", 300)],
  ...totals,
  veg: true,
});

/** A week by weekday (0 = Sunday): meat Monday to Friday, vegetarian at the weekend. */
const plan: DietPlan = {
  id: "p1",
  createdAt: new Date(2026, 10, 20).getTime(),
  days: [0, 1, 2, 3, 4, 5, 6].map((w) => (w === 0 || w === 6 ? vegDay(w) : meatDay(w))),
};

void test("each date gets its own weekday's meals (ISS-065)", () => {
  assert.equal(planDayFor(plan, sunday).kind, "veg");
  assert.equal(planDayFor(plan, sunday).meals[0].id, "vb0");
  assert.equal(planDayFor(plan, sunday).ref, 0);
  assert.equal(planDayFor(plan, monday).kind, "main");
  assert.equal(planDayFor(plan, monday).meals[0].id, "b1");
  // A one-day plan serves its day every day.
  const single: DietPlan = { ...plan, days: [meatDay(9)] };
  assert.equal(planDayFor(single, sunday).meals[0].id, "b9");
  assert.equal(planDayFor(single, monday).meals[0].id, "b9");
});

void test("a route param comes back as the same day", () => {
  assert.equal(parsePlanDayRef("vrat"), "vrat");
  assert.equal(parsePlanDayRef("3"), 3);
  assert.equal(typeof parsePlanDayRef("9"), "number");
  assert.equal(planDayAt(plan, 6).kind, "veg");
});

const vratDay = {
  meals: [meal("fb", "Sabudana Khichdi (Vrat)", 200), meal("fd", "Vrat Aloo Jeera (Sendha Namak)", 250)],
  totalCalories: 900,
  totalMacros: { protein: 30, fat: 30, carbs: 120 },
};

void test("a day marked as a fast gets the vrat day, whatever the week says (ISS-032)", () => {
  const fasting = withVratDate({ ...plan, vratDay }, monday, true);
  assert.equal(planDayFor(fasting, monday).kind, "vrat");
  assert.equal(planDayFor(fasting, monday).meals[0].name, "Sabudana Khichdi (Vrat)");
  // Only that date: Sunday is still the vegetarian day.
  assert.equal(planDayFor(fasting, sunday).kind, "veg");
  // Unmarking brings the usual day back, and marking twice keeps one entry.
  assert.equal(planDayFor(withVratDate(fasting, monday, false), monday).kind, "main");
  assert.deepEqual(withVratDate(fasting, monday, true).vratDates, [dayKey(monday)]);
  // A date marked before the vrat day exists serves the usual day.
  assert.equal(planDayFor(withVratDate(plan, monday, true), monday).kind, "main");
  assert.equal(planDayFor(withVratDate(plan, monday, true), monday).meals[0].id, "b1");
});

void test("swapping on a fast changes the vrat day only", () => {
  const fasting = { ...plan, vratDay };
  const next = replacePlanMeal(fasting, "vrat", 0, meal("new", "Makhana", 60, 6));
  assert.equal(next.vratDay?.meals[0].name, "Makhana");
  assert.equal(next.days, plan.days);
});

void test("a fast is vegetarian, but a vegan or Jain plan stays so", () => {
  assert.equal(dietOfDay({ ...plan, dietaryPreference: "none" }, "vrat"), "vegetarian");
  assert.equal(dietOfDay({ ...plan, dietaryPreference: "vegan" }, "vrat"), "vegan");
  assert.equal(dietOfDay({ ...plan, dietaryPreference: "jain" }, "vrat"), "jain");
  assert.equal(dietOfDay({ ...plan, dietaryPreference: "vegan" }, "veg"), "vegetarian");
  assert.equal(dietOfDay({ ...plan, dietaryPreference: "eggetarian" }, "main"), "eggetarian");
});

void test("replacing a meal recomputes that day's totals and leaves the other days alone", () => {
  const next = replacePlanMeal(plan, 6, 1, meal("new", "Rajma", 250, 40));
  assert.equal(next.days[6].meals[1].name, "Rajma");
  assert.equal(next.days[6].totalMacros.protein, 80);
  assert.equal(next.days[6].veg, true);
  for (const w of [0, 1, 2, 3, 4, 5]) assert.equal(next.days[w], plan.days[w]);

  const monday = replacePlanMeal(plan, 1, 0, meal("new", "Oats", 200, 10));
  assert.equal(monday.days[1].meals[0].name, "Oats");
  assert.equal(monday.days[1].totalMacros.protein, 50);
  assert.equal(monday.days[2], plan.days[2]);
});

void test("consistency counts eaten over planned, and today only by what's marked", () => {
  const logs = new Map<string, PlanDayLog>([
    // Yesterday (Saturday, a veg day): two of three eaten, one skipped.
    [dayKey(new Date(2026, 10, 28)), { vb6: { status: "eaten", at: 1 }, vl6: { status: "eaten", at: 1 }, vd6: { status: "skipped", at: 1 } }],
    // Today: breakfast eaten, nothing else marked yet.
    [dayKey(sunday), { vb0: { status: "eaten", at: 1 } }],
  ]);
  const result = weeklyConsistency(plan, (key) => logs.get(key) ?? {}, sunday);
  assert.equal(result.days, 7);
  assert.equal(result.eaten, 3);
  assert.equal(result.skipped, 1);
  // Six past days of three meals, plus the one marked today.
  assert.equal(result.planned, 19);
  assert.equal(result.percent, 16);
});

void test("days before the plan was made don't count", () => {
  const fresh = { ...plan, createdAt: new Date(2026, 10, 28, 20).getTime() };
  const result = weeklyConsistency(fresh, () => ({}), sunday);
  assert.equal(result.days, 2);
  assert.equal(result.planned, 3);
});

void test("the shopping list sums a week by aisle, meat and veg days each where they fall", () => {
  const sections = buildShoppingList(plan, monday);
  const items = new Map(sections.flatMap((s) => s.items.map((i) => [i.key, i])));
  // Monday to Friday is meat, Saturday and Sunday veg.
  assert.equal(items.get("chicken curry")?.grams, 250 * 5);
  assert.equal(items.get("paneer curry")?.grams, 250 * 2);
  // Dal is in both days: every day.
  assert.equal(items.get("dal")?.grams, 300 * 7);
  assert.equal(items.get("dal")?.aisle, "protein");
  assert.equal(items.get("poha")?.aisle, "grain");
  // Aisles in walking order, biggest amounts first within each.
  const order = sections.map((s) => AISLE_ORDER.indexOf(s.aisle));
  assert.deepEqual(order, [...order].sort((x, y) => x - y));
  const protein = sections.find((s) => s.aisle === "protein")?.items.map((i) => i.grams) ?? [];
  assert.deepEqual(protein, [...protein].sort((x, y) => y - x));
});

void test("plan dishes become raw groceries, summed across dishes (ISS-037)", () => {
  const indian: DietPlan = {
    ...plan,
    days: [
      {
        meals: [meal("l", "Toor / Arhar Dal Fry", 200), meal("d", "Curd Rice (Thayir Sadam)", 250), meal("r", "Whole Wheat Roti / Phulka", 100)],
        ...totals,
      },
    ],
  };
  const items = new Map(buildShoppingList(indian, monday).flatMap((s) => s.items.map((i) => [i.key, i])));
  // No cooked dishes on the list.
  assert.equal(items.get("toor / arhar dal fry"), undefined);
  assert.equal(items.get("curd rice (thayir sadam)"), undefined);
  // Dry dal and rice, not cooked weight: well under the dishes' 1.4 kg and 1.75 kg a week.
  assert.equal(items.get("toor / arhar dal")?.aisle, "protein");
  const dal = items.get("toor / arhar dal")?.grams ?? 0;
  assert.ok(dal > 300 && dal < 600, String(dal));
  const rice = items.get("rice")?.grams ?? 0;
  assert.ok(rice > 200 && rice < 500, String(rice));
  assert.equal(items.get("curd (dahi)")?.aisle, "dairy");
  assert.equal(items.get("atta (whole wheat flour)")?.aisle, "grain");
  // Cooking oil comes from both the dal and the curd rice.
  assert.ok((items.get("cooking oil")?.grams ?? 0) > 0);
});

void test("a dish with no grocery breakdown is listed by its name", () => {
  const items = buildShoppingList({ ...plan, days: [{ meals: [meal("x", "Grandma's Special Thali", 300)], ...totals }] }, monday)
    .flatMap((s) => s.items);
  assert.deepEqual(items.map((i) => [i.name, i.grams]), [["Grandma's Special Thali", 300 * 7]]);
});

void test("aisles are guessed from names when a plan doesn't say", () => {
  assert.equal(aisleOf({ name: "Vegetable Poha with Peanuts" }), "grain");
  assert.equal(aisleOf({ name: "Butter Chicken" }), "protein");
  assert.equal(aisleOf({ name: "Mixed Nuts" }), "fat");
  assert.equal(aisleOf({ name: "Curd / Dahi" }), "dairy");
  assert.equal(aisleOf({ name: "Something new" }), "other");
  assert.equal(aisleOf({ name: "Mixed Nuts", aisle: "other" }), "other");
});

void test("grams read as a shopper would write them", () => {
  assert.equal(formatGrams(745), "750 g");
  assert.equal(formatGrams(2100), "2.1 kg");
  assert.equal(formatGrams(4), "4 g");
});

void test("shopping list keeps pantry staples visible and marks them atHome (ISS-073)", () => {
  const indian: DietPlan = {
    ...plan,
    days: [
      {
        meals: [meal("l", "Toor / Arhar Dal Fry", 200), meal("d", "Steamed White Rice (Sona Masoori)", 150), meal("r", "Whole Wheat Roti / Phulka", 100)],
        ...totals,
      },
    ],
  };
  const items = new Map(
    buildShoppingList(indian, monday, 7, ["toor_dal", "white_rice", "mustard_oil"])
      .flatMap((s) => s.items.map((i) => [i.key, i]))
  );
  assert.equal(items.get("toor / arhar dal")?.atHome, true);
  assert.equal(items.get("rice")?.atHome, true);
  assert.equal(items.get("cooking oil")?.atHome, true);
  assert.equal(items.get("atta (whole wheat flour)")?.atHome, undefined);
});
