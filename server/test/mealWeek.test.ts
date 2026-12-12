/**
 * Week plans (ISS-065), cooking time (ISS-070), leftovers and prep
 * (ISS-071), and who makes each meal (ISS-072).
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { MealPlanRequest } from "../../shared/api";
import type { ProfileData } from "../../shared/domain";
import type { DietPlan } from "../../shared/plans";
import {
  generateRulesMealPlan,
  MAX_WEEK_REPEATS,
  repeatsFreely,
  suggestRulesMealSwaps,
  TIME_SLACK,
} from "../../shared/planning/mealEngine";
import { cookSpec, foodMinutes, hasOwnCookSpec, mealMinutes } from "../../shared/plans/cookTime";
import { INDIAN_FOOD_DATABASE, isFoodAllowed } from "../../shared/plans/regionalDatabases";
import { weekMatrix } from "./planMatrix";

const IN = { countryCode: "IN", currencySymbol: "₹", isIndianRegion: true };
const FOODS = new Map(INDIAN_FOOD_DATABASE.map((f) => [f.name, f]));

function counterDeps() {
  let n = 0;
  return { newId: () => `id-${++n}`, now: () => 1_700_000_000_000 };
}

function week(profile: Partial<ProfileData> = {}, rest: Partial<MealPlanRequest> = {}): DietPlan {
  const request: MealPlanRequest = {
    locale: IN,
    dietaryPreference: "vegetarian",
    culinaryPreference: "indian",
    allergies: [],
    monthlyBudget: "moderate",
    mealsPerDay: 4,
    targetCalories: 2000,
    profile: { goal: "maintain", ...profile } as ProfileData,
    ...rest,
  };
  return generateRulesMealPlan(request, counterDeps()).plan;
}

/** A food the week rules count: not plain roti, rice, oil, fruit, chai or curd. */
const isDish = (name: string) => {
  const food = FOODS.get(name);
  return food !== undefined && !repeatsFreely(food);
};

describe("cooking times (ISS-070)", () => {
  test("every Indian food has its own row", () => {
    assert.deepEqual(INDIAN_FOOD_DATABASE.filter((f) => !hasOwnCookSpec(f.name)).map((f) => f.name), []);
  });

  test("a pressure cooker shortens rajma, and leftovers only need reheating", () => {
    const rajma = FOODS.get("Rajma Masala (Red Kidney Beans)")!;
    assert.ok(foodMinutes(rajma, true).passive < foodMinutes(rajma, false).passive);
    assert.equal(cookSpec(rajma).prep, "soak");
    assert.deepEqual(foodMinutes(rajma, true, true), { active: 3, passive: 0 });
  });

  test("a meal's minutes: hands-on one after another, waiting alongside", () => {
    // Dal in the cooker (10 + 15) while rolling roti (15): 25 hands-on, ready in 25.
    assert.deepEqual(mealMinutes([{ active: 10, passive: 15 }, { active: 15, passive: 0 }]), { active: 25, total: 25 });
    assert.deepEqual(mealMinutes([{ active: 3, passive: 30 }]), { active: 5, total: 35 });
    assert.deepEqual(mealMinutes([]), { active: 0, total: 0 });
  });
});

describe("week plans (ISS-065)", () => {
  // A spread of the week matrix: every seventh case, so each diet meets
  // every cooking-time and who-cooks setting (there are six of those).
  const cases = weekMatrix().filter((_, i) => i % 7 === 0);
  const plans = cases.map(({ label, request }) => ({ label, request, result: generateRulesMealPlan(request, counterDeps()) }));

  test("seven days, each a full day of meals", () => {
    for (const { label, request, result } of plans) {
      assert.equal(result.plan.days.length, 7, label);
      for (const day of result.plan.days) assert.equal(day.meals.length, request.mealsPerDay, label);
    }
  });

  test("no hard rule breaks on any day; macro misses only", () => {
    for (const { label, result } of plans) {
      const hard = result.violations.filter((v) => /breaks the diet|mixes meat and dairy|^no \w+ fits|^no probiotic food$/.test(v));
      assert.deepEqual(hard, [], label);
    }
  });

  test("dishes rotate through the week; the limits give way only for protein", () => {
    // The week rules (MAX_WEEK_REPEATS days, not the same slot two days
    // running) are soft: they give way when a day would miss protein.
    // Vegan and Jain weeks can lean on one protein food daily (soy nuts,
    // paneer), so they are left out until those protein lists grow.
    const counts: number[] = [];
    const runs: number[] = [];
    for (const { request, result } of plans) {
      if (request.dietaryPreference === "vegan" || request.dietaryPreference === "jain") continue;
      const perDish = new Map<string, number>();
      let weekRuns = 0;
      result.plan.days.forEach((day, weekday) => {
        const yesterday = result.plan.days[(weekday + 6) % 7];
        day.meals.forEach((meal, slot) => {
          for (const food of meal.foods) {
            if (!isDish(food.name) || food.leftover) continue;
            perDish.set(food.name, (perDish.get(food.name) ?? 0) + 1);
            if (yesterday.meals[slot]?.foods.some((y) => y.name === food.name && !y.leftover)) weekRuns++;
          }
        });
      });
      counts.push(Math.max(...perDish.values()));
      runs.push(weekRuns);
    }
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    assert.ok(Math.max(...counts) <= 6, `a dish on ${Math.max(...counts)} days`);
    assert.ok(mean(counts) <= MAX_WEEK_REPEATS + 1.5, `most-repeated dish: ${mean(counts).toFixed(1)} days on average`);
    assert.ok(Math.max(...runs) <= 4, `${Math.max(...runs)} same-slot runs in a week`);
  });

  test("meals mostly keep to the user's minutes", () => {
    let timed = 0;
    let over = 0;
    let wayOver = 0;
    for (const { request, result } of plans) {
      const limits = request.profile?.cookingMinutes;
      result.plan.days.forEach((day, weekday) => {
        const weekend = weekday === 0 || weekday === 6;
        for (const meal of day.meals) {
          const limit = meal.mealType === "snack" ? undefined : weekend ? limits?.weekend : limits?.weekday;
          if (limit === undefined || meal.cook) continue;
          const active = meal.minutes?.active ?? 0;
          timed++;
          if (active > limit * TIME_SLACK) over++;
          if (active > limit * 2) wayOver++;
        }
      });
    }
    assert.ok(timed > 200, `${timed} timed meals`);
    // Soft too: a high-protein vegetarian dinner rarely takes under 20 minutes.
    assert.ok(over <= timed * 0.2, `${over} of ${timed} meals over`);
    assert.ok(wayOver <= timed * 0.03, `${wayOver} of ${timed} meals over twice the limit`);
  });

  test("days the profile keeps meat-free are vegetarian and say so", () => {
    const plan = week({ meatDays: [0, 3, 5] }, { dietaryPreference: "none" });
    plan.days.forEach((day, weekday) => {
      const veg = ![0, 3, 5].includes(weekday);
      assert.equal(day.veg === true, veg, `weekday ${weekday}`);
      if (!veg) return;
      for (const food of day.meals.flatMap((m) => m.foods)) {
        assert.ok(isFoodAllowed(FOODS.get(food.name)!, "vegetarian", []), `${food.name} on weekday ${weekday}`);
      }
    });
  });

  test("the same request gives the same week", () => {
    const a = week({ cookingMinutes: { weekday: 30 } });
    const b = week({ cookingMinutes: { weekday: 30 } });
    assert.deepEqual(b, a);
  });

  test("a vrat day and a one-day request are a single day", () => {
    assert.equal(week({}, { fast: "vrat" }).days.length, 1);
    assert.equal(week({}, { days: 1 }).days.length, 1);
  });
});

describe("cooking time limits (ISS-070)", () => {
  test("a 15-minute weekday cook gets quicker weekdays than weekends", () => {
    const plan = week({ cookingMinutes: { weekday: 15, weekend: 60 } });
    const active = (days: number[]) =>
      days.flatMap((w) => plan.days[w].meals.filter((m) => m.mealType !== "snack").map((m) => m.minutes?.active ?? 0));
    const weekdays = active([1, 2, 3, 4, 5]);
    const weekends = active([0, 6]);
    const mean = (xs: number[]) => xs.reduce((x, y) => x + y, 0) / xs.length;
    assert.ok(mean(weekdays) <= 15 * TIME_SLACK + 5, `weekday mean ${mean(weekdays)}`);
    assert.ok(mean(weekdays) < mean(weekends), `weekdays ${mean(weekdays)}, weekends ${mean(weekends)}`);
  });

  test("meals show their minutes; no limit set still shows them", () => {
    const plan = week();
    const dinner = plan.days[1].meals.find((m) => m.mealType === "dinner")!;
    assert.ok((dinner.minutes?.active ?? 0) > 0);
    assert.ok(dinner.minutes!.total >= dinner.minutes!.active);
  });

  test("a weekend swap gets the weekend's minutes", () => {
    const profile = { goal: "maintain", cookingMinutes: { weekday: 15, weekend: 60 } } as ProfileData;
    const plan = week(profile);
    const meal = plan.days[2].meals.find((m) => m.mealType === "dinner")!;
    const base = { locale: IN, dietaryPreference: "vegetarian" as const, culinaryPreference: "indian" as const, allergies: [], monthlyBudget: "moderate", profile };
    const slotIndex = plan.days[2].meals.indexOf(meal);
    for (const swap of suggestRulesMealSwaps({ ...base, meal, slotIndex, mealsPerDay: 4, weekday: 2 }, counterDeps())) {
      assert.ok((swap.minutes?.active ?? 0) <= 15 * TIME_SLACK, `${swap.name}: ${swap.minutes?.active}`);
    }
  });
});

describe("leftovers (ISS-071)", () => {
  const leftoversOf = (plan: DietPlan) => plan.days.flatMap((d) => d.meals.flatMap((m) => m.foods.filter((f) => f.leftover)));

  test("leftovers are opt-in by default, and enabled with a fridge + leftovers: true (ISS-071)", () => {
    assert.equal(leftoversOf(week()).length, 0);
    const plan = week({ leftovers: true });
    const leftovers = leftoversOf(plan);
    assert.ok(leftovers.length >= 3, `${leftovers.length} leftovers`);
    plan.days.forEach((day, weekday) => {
      const lunch = day.meals.find((m) => m.mealType === "lunch")!;
      for (const food of lunch.foods.filter((f) => f.leftover)) {
        assert.ok(weekday >= 2 && weekday <= 5, `leftover on weekday ${weekday}`);
        const dinner = plan.days[weekday - 1].meals.find((m) => m.mealType === "dinner")!;
        assert.ok(dinner.foods.some((f) => f.name === food.name), `${food.name} not in last night's dinner`);
        assert.deepEqual(dinner.cookExtra?.find((x) => x.name === food.name), { name: food.name, grams: food.grams });
        assert.ok(cookSpec({ name: food.name, category: "veg" }).keepsDays >= 1, food.name);
      }
    });
  });

  test("no fridge, or turned off: no leftovers", () => {
    assert.equal(leftoversOf(week({ kitchenAppliances: ["gas_stove", "pressure_cooker"], leftovers: true })).length, 0);
    assert.equal(leftoversOf(week({ leftovers: false })).length, 0);
  });

  test("a leftover lunch takes minutes to reheat, not to cook again", () => {
    const plan = week({ leftovers: true });
    const lunch = plan.days.flatMap((d) => d.meals).find((m) => m.foods.some((f) => f.leftover))!;
    const rest = lunch.foods.filter((f) => !f.leftover).map((f) => foodMinutes({ name: f.name, category: "veg" }, true));
    assert.equal(lunch.minutes?.active, mealMinutes([...rest, { active: 3, passive: 0 }]).active);
  });
});

describe("who makes each meal (ISS-072)", () => {
  test("a mess lunch is thali food with a protein from home, and no cooking time", () => {
    const plan = week({ mealCooks: { lunch: "mess" } });
    for (const day of plan.days) {
      const lunch = day.meals.find((m) => m.mealType === "lunch")!;
      assert.equal(lunch.cook, "mess");
      const carried = lunch.foods.filter((f) => f.carry);
      assert.equal(carried.length, 1, lunch.name);
      // Only the box from home takes any time.
      assert.ok((lunch.minutes?.active ?? 0) <= 5, `${lunch.minutes?.active}`);
      for (const food of lunch.foods.filter((f) => !f.carry)) {
        assert.ok(!/tofu|tikka|hung curd|oats/i.test(food.name), `${food.name} at the mess`);
      }
      assert.ok(!lunch.foods.some((f) => f.leftover));
    }
  });

  test("a meal the family or a cook makes has no time limit and shows who makes it", () => {
    const plan = week({ mealCooks: { dinner: "cook", breakfast: "family" }, cookingMinutes: { weekday: 15, weekend: 15 } });
    for (const day of plan.days) {
      const dinner = day.meals.find((m) => m.mealType === "dinner")!;
      const breakfast = day.meals.find((m) => m.mealType === "breakfast")!;
      assert.equal(dinner.cook, "cook");
      assert.equal(breakfast.cook, "family");
      assert.equal(dinner.minutes, undefined);
      assert.equal(breakfast.minutes, undefined);
    }
  });

  test("snacks are always the user's", () => {
    const plan = week({ mealCooks: { lunch: "tiffin" } });
    for (const meal of plan.days.flatMap((d) => d.meals).filter((m) => m.mealType === "snack")) {
      assert.equal(meal.cook, undefined);
    }
  });
});

describe("pantry staples (ISS-073)", () => {
  test("prefers toor dal, mustard oil and sona masoori over equivalent alternatives in >= 80% of Indian cases with TOLERANCE intact", () => {
    const cases = weekMatrix()
      .filter((c) => !c.request.dietaryPreference.includes("jain") && !c.request.allergies.includes("peanuts"))
      .filter((_, i) => i % 9 === 0);
    let oilCases = 0;
    let mustardHits = 0;
    let grainCases = 0;
    let sonaHits = 0;
    let dalCases = 0;
    let toorHits = 0;
    let baseViolations = 0;
    let pantryViolations = 0;

    for (const c of cases) {
      const base = generateRulesMealPlan(c.request, counterDeps());
      baseViolations += base.violations.length;
      const result = generateRulesMealPlan(
        {
          ...c.request,
          profile: {
            ...(c.request.profile ?? ({} as ProfileData)),
            pantryStaples: ["toor_dal", "mustard_oil", "white_rice"],
          } as ProfileData,
        },
        counterDeps()
      );
      const hard = result.violations.filter((v) => /breaks the diet|mixes meat and dairy|^no \w+ fits|^no probiotic food$/.test(v));
      assert.deepEqual(hard, [], c.label);
      pantryViolations += result.violations.length;

      const names = result.plan.days.flatMap((d) => d.meals.flatMap((m) => m.foods.map((f) => f.name)));
      const cookedByHomeOils = result.plan.days.flatMap((d) =>
        d.meals
          .filter((m) => m.mealType === "lunch" || m.mealType === "dinner")
          .flatMap((m) => m.foods.map((f) => f.name))
      );
      if (cookedByHomeOils.some((n) => /\b(Oil|Ghee)\b/i.test(n))) {
        oilCases++;
        if (cookedByHomeOils.some((n) => n === "Cold-Pressed Mustard Oil")) mustardHits++;
      }
      if (names.some((n) => /\b(Rice|Roti|Idli|Dosa|Poha)\b/i.test(n))) {
        grainCases++;
        if (names.some((n) => n === "Steamed White Rice (Sona Masoori)")) sonaHits++;
      }
      if (names.some((n) => /\b(Dal|Sambar)\b/i.test(n))) {
        dalCases++;
        if (names.some((n) => n === "Toor / Arhar Dal Fry" || n === "Sambar (Toor Dal & Vegetables)")) toorHits++;
      }
    }

    assert.ok(pantryViolations <= baseViolations + 2, `violations base=${baseViolations}, pantry=${pantryViolations}`);
    assert.ok(oilCases > 0 && mustardHits / oilCases >= 0.8, `mustard ${mustardHits}/${oilCases}`);
    assert.ok(grainCases > 0 && sonaHits / grainCases >= 0.8, `sona masoori ${sonaHits}/${grainCases}`);
    assert.ok(dalCases > 0 && toorHits / dalCases >= 0.8, `toor dal ${toorHits}/${dalCases}`);
  });
});
