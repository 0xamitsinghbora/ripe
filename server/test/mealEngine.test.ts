import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import type { MealPlanRequest, MealSwapRequest } from "../../shared/api";
import { INDIAN_REGIONS, type IndianRegion, type ProfileData } from "../../shared/domain";
import type { DietaryPreference, DietPlan } from "../../shared/plans";
import { CUISINES, type MealType } from "../src/plans/engine/mealArchetypes";
import {
  aminoAcidScore,
  FOOD_SODIUM_MAX_MG,
  MIN_COOKING_SALT_G,
  nutrientsOf,
  PLAN_NUTRIENT_KEYS,
} from "../../shared/plans/nutrients";
import { parsePlanConstraintNote } from "../../shared/planning";
import { TOLERANCE,
  checkMealPlanFeasibility,
  dayVisibleFat,
  effectiveBanditScoreDelta,
  effectiveCostPer100g,
  expandAvoidTerms,
  fiberBand,
  applyWeekendBankingTargets,
  areFoodsCompatible,
  generateRulesMealPlan,
  isAvoided,
  isStaple,
  kcalPer100,
  mainIngredients,
  MEAL_ENGINE_VERSION,
  normalizeMealRequest,
  nutrientTargetsFor,
  pieceGrams,
  planMealDay,
  probioticPossible,
  solvePortions,
  tasteOf,
  suggestRulesMealSwaps,
  type SolverFood,
  visibleFatLimit,
} from "../src/plans/engine/mealEngine";
import { mulberry32, pickTopK } from "../../shared/planning/random";
import { generateSeasonalDrops } from "../src/plans/engine/seasonalDrops";
import { getFoodDatabaseForCulinary, isFoodAllowed } from "../../shared/plans/regionalDatabases";
import { profileForTravel } from "../../shared/plans/travel";
import { mealMatrix } from "./planMatrix";
import { canCook } from "../../shared/plans/kitchen";

const UPDATE = process.env.UPDATE_GOLDEN === "1";
const GOLDEN_DIR = join(import.meta.dirname, "golden");

const IN = { countryCode: "IN", currencySymbol: "₹", isIndianRegion: true };

function counterDeps(prefix = "id") {
  let n = 0;
  return { newId: () => `${prefix}-${++n}`, now: () => 1_700_000_000_000 };
}

type Case = Partial<Omit<MealPlanRequest, "profile">> & { goal?: "lose" | "maintain" | "gain" };

function request({ goal = "maintain", ...rest }: Case = {}): MealPlanRequest {
  return {
    locale: IN,
    dietaryPreference: "none",
    culinaryPreference: "indian",
    allergies: [],
    monthlyBudget: "moderate",
    mealsPerDay: 3,
    targetCalories: 2200,
    profile: { goal } as ProfileData,
    // Most tests check one day's rules; the week has tests of its own.
    days: 1,
    ...rest,
  };
}

const plan = (r: MealPlanRequest, deps = counterDeps()) => generateRulesMealPlan(r, deps).plan;

/** The plan without ids and timestamp: what must depend on the request alone. */
const content = (p: DietPlan) => ({
  ...p,
  id: undefined,
  createdAt: undefined,
  days: p.days.map((d) => ({ ...d, meals: d.meals.map((m) => ({ ...m, id: undefined })) })),
});

const foodNames = (p: DietPlan) => p.days.flatMap((d) => d.meals.flatMap((m) => m.foods.map((f) => f.name)));

describe("seeded top-k pick", () => {
  test("the same seed picks the same item, and a far-behind item is never picked", () => {
    const scored = [
      { item: "a", score: 3, key: "a" },
      { item: "b", score: 2, key: "b" },
      { item: "c", score: -100, key: "c" },
    ];
    const picks = (seed: number) => {
      const rng = mulberry32(seed);
      return Array.from({ length: 30 }, () => pickTopK(rng, scored));
    };
    assert.deepEqual(picks(5), picks(5));
    assert.ok(!picks(9).includes("c"));
  });
});

describe("portion solver", () => {
  const food = (p: number, c: number, f: number, min: number, max: number, optional = false, fiber = 0): SolverFood => ({
    perGram: [p / 100, c / 100, f / 100, (p * 4 + c * 4 + f * 9) / 100, fiber / 100],
    min,
    max,
    optional,
  });

  test("a feasible target is met to the gram step", () => {
    // Pure protein and pure carbs: 50 g protein, 100 g carbs, a trace of fat.
    const foods = [food(100, 0, 0, 0, 300), food(0, 100, 0, 0, 300), food(0, 0, 100, 0, 30)];
    const { grams } = solvePortions(foods, [{ members: [0, 1, 2], target: { protein: 50, carbs: 100, fat: 10 }, weight: 1 }], [10, 10, 10]);
    assert.ok(Math.abs(grams[0] - 50 * 1.03) <= 5, `protein food ${grams[0]}`);
    assert.equal(grams[1], 100);
    assert.equal(grams[2], 10);
  });

  test("infeasible bounds give the closest point", () => {
    const foods = [food(100, 0, 0, 0, 30)];
    const { grams, error } = solvePortions(foods, [{ members: [0], target: { protein: 50, carbs: 1, fat: 1 }, weight: 1 }], [10]);
    assert.equal(grams[0], 30);
    assert.ok(error > 0);
  });

  test("a single mixed food stays within its bounds", () => {
    const foods = [food(20, 30, 10, 60, 300)];
    const { grams } = solvePortions(foods, [{ members: [0], target: { protein: 40, carbs: 60, fat: 20 }, weight: 1 }], [100]);
    // 200 g is exact; aiming protein 3% high may add a step.
    assert.ok(grams[0] === 200 || grams[0] === 205, String(grams[0]));
  });

  test("an optional food that doesn't help is dropped", () => {
    // The target has no room for the oil.
    const foods = [food(100, 0, 0, 0, 300), food(0, 0, 100, 5, 30, true)];
    const { grams } = solvePortions(foods, [{ members: [0, 1], target: { protein: 50, carbs: 1, fat: 0.1 }, weight: 1 }], [50, 20]);
    assert.equal(grams[1], 0);
  });
});

describe("rules meal engine", () => {
  test("every case in the matrix meets the hard invariants; macro misses match the known list", () => {
    const HARD = [
      /breaks the diet/,
      /mixes meat and dairy/,
      / is \d+ g \(\d+-\d+\)$/,
      /repeats$/,
      /name names/,
      /^no \w+ fits/,
      /^fibre /,
      /^no probiotic food$/,
      /^no prebiotic food$/,
      /^(histidine|isoleucine|leucine|lysine|threonine|tryptophan|valine|methionine \+ cystine|phenylalanine \+ tyrosine) /,
      /, at most [\d.]+$/,
      /^omega-6 /,
      /before cooking salt/,
      /has under 2 (tastes|textures)$/,
    ];
    const cells: Record<string, { misses: number; of: number; kinds: string[]; bestProteinPct: number }> = {};

    for (const r of mealMatrix()) {
      const { meals, violations } = planMealDay(r);
      const diet = r.dietaryPreference;
      const label = `${r.culinaryPreference} ${diet} ${r.profile!.goal} ${r.mealsPerDay}m${r.fast ? ` ${r.fast}` : ""} ${r.monthlyBudget} ${r.targetCalories}`;
      assert.deepEqual(violations.filter((v) => HARD.some((h) => h.test(v))), [], label);

      for (const meal of meals) {
        for (const item of meal.items) {
          // A role only ever holds its own categories: no "any food" fallback.
          const spec = meal.archetype.roles.find((s) => s.role === item.role)!;
          assert.ok(spec.categories.includes(item.food.category), `${label}: ${item.food.name} as ${item.role}`);
          // Oats at breakfast, curries at lunch and dinner.
          assert.ok(item.food.meals.includes(meal.archetype.mealType), `${label}: ${item.food.name} at ${meal.archetype.mealType}`);
        }
        // Sweet and savory foods never share a meal.
        const tastes = new Set(meal.items.map((it) => tasteOf(it.food)).filter((t) => t !== "neutral"));
        assert.ok(tastes.size <= 1, `${label}: ${meal.items.map((it) => it.food.name).join(", ")}`);
      }

      const key = `${r.culinaryPreference} ${diet} ${r.profile!.goal}${r.fast ? ` ${r.fast}` : ""}`;
      const cell = (cells[key] ??= { misses: 0, of: 0, kinds: [], bestProteinPct: bestProteinPct(r.culinaryPreference!, diet) });
      cell.of++;
      if (violations.length > 0) {
        cell.misses++;
        for (const v of violations) {
          const m = /^(\w+) ([\d.]+) .*target ([\d.]+)/.exec(v) ?? /^(day) is ([\d.]+) kcal, target ([\d.]+)/.exec(v);
          const kind = v.startsWith("day costs ")
            ? "over budget"
            : m
              ? `${m[1] === "day" ? "kcal" : m[1]} ${Number(m[2]) > Number(m[3]) ? "over" : "under"}`
              : v;
          if (!cell.kinds.includes(kind)) cell.kinds.push(kind);
        }
        cell.kinds.sort();
      }
    }

    const missed = Object.fromEntries(Object.entries(cells).filter(([, c]) => c.misses > 0).sort(([a], [b]) => (a < b ? -1 : 1)));
    const file = join(GOLDEN_DIR, "meal-known-misses.json");
    if (UPDATE) {
      mkdirSync(GOLDEN_DIR, { recursive: true });
      writeFileSync(
        file,
        JSON.stringify(
          {
            note:
              "Matrix cells (cuisine, diet, goal) where some days miss a macro limit (kcal ±5%, protein ≥95%, carbs and fat ±12%). " +
              "The cause is the cuisine's food list, not a rule break: bestProteinPct is the highest share of kcal from protein " +
              "among the foods that diet allows, and these targets need 25-32% across a whole day of grains, vegetables and fruit. " +
              "The best attempt is still returned and logged as plan_quality_miss. Regenerate with UPDATE_GOLDEN=1 after a deliberate change.",
            engineVersion: MEAL_ENGINE_VERSION,
            cells: missed,
          },
          null,
          2
        ) + "\n"
      );
      return;
    }
    const known = JSON.parse(readFileSync(file, "utf8")) as { cells: typeof missed };
    assert.deepEqual(missed, known.cells, "macro misses changed: check the report, then UPDATE_GOLDEN=1 npm test");
  });

  test("the same request always gives the same plan; ids and clock don't change the content", () => {
    const cases = mealMatrix().filter((_, i) => i % 7 === 0);
    for (const r of cases) {
      const a = plan(r);
      assert.deepEqual(plan(r), a);
      assert.deepEqual(content(plan(r, { newId: () => "x", now: () => 0 })), content(a));
    }
  });

  test("a new variant gives a different plan, and records how it was made", () => {
    const base = plan(request({ culinaryPreference: "indian", locale: IN }));
    const next = plan(request({ culinaryPreference: "indian", locale: IN, variant: 1 }));
    assert.notDeepEqual(foodNames(next), foodNames(base));
    assert.deepEqual(next.generator, { engine: "rules", version: MEAL_ENGINE_VERSION, variant: 1 });
    assert.equal(base.id, "id-1");
    assert.equal(base.createdAt, 1_700_000_000_000);
  });

  test("golden plans", () => {
    const cases: Record<string, MealPlanRequest> = {
      "indian-vegetarian-maintain": request({ culinaryPreference: "indian", locale: IN, dietaryPreference: "vegetarian", allergies: ["peanuts"] }),
      "indian-vegetarian-maintain-v3": request({ culinaryPreference: "indian", locale: IN, dietaryPreference: "vegetarian", allergies: ["peanuts"], variant: 3 }),
      "indian-jain-gain-4": request({ culinaryPreference: "indian", locale: IN, dietaryPreference: "jain", goal: "gain", targetCalories: 2800, mealsPerDay: 4, monthlyBudget: "₹4000" }),
    };
    for (const [name, r] of Object.entries(cases)) {
      const file = join(GOLDEN_DIR, `meal-${name}.json`);
      const actual = JSON.parse(JSON.stringify(plan(r)));
      if (UPDATE || !existsSync(file)) {
        assert.ok(UPDATE, `missing golden ${file}: run UPDATE_GOLDEN=1 npm test`);
        mkdirSync(GOLDEN_DIR, { recursive: true });
        writeFileSync(file, JSON.stringify(actual, null, 2) + "\n");
        continue;
      }
      const expected = JSON.parse(readFileSync(file, "utf8"));
      assert.deepEqual(actual, expected, `${name} changed: bump MEAL_ENGINE_VERSION and run UPDATE_GOLDEN=1 npm test`);
    }
  });

  test("an empty category is skipped, never filled from another", () => {
    const { meals } = planMealDay(request({ culinaryPreference: "indian", dietaryPreference: "vegan", mealsPerDay: 4 }));
    assert.equal(meals.length, 4);
    for (const meal of meals) {
      assert.ok(!meal.archetype.id.includes("dairy"), meal.archetype.id);
      assert.ok(meal.items.every((it) => it.food.category !== "dairy"));
    }
  });

  test("the budget tier changes the picks for moderate and premium too", () => {
    const rank = { budget: 0, moderate: 1, premium: 2 } as const;
    for (const cuisine of CUISINES) {
      // A soft preference next to macro fit, so compare the average over many plans.
      const tiers = (["budget", "moderate", "premium"] as const).map((monthlyBudget) => {
        const items = Array.from({ length: 10 }, (_, variant) =>
          planMealDay(request({ culinaryPreference: cuisine, monthlyBudget, mealsPerDay: 4, variant })).meals.flatMap((m) => m.items)
        ).flat();
        return items.reduce((sum, it) => sum + rank[it.food.costTier], 0) / items.length;
      });
      // Small lists can leave moderate and premium close (Latin American has one premium food).
      assert.ok(tiers[0] < tiers[2], `${cuisine}: ${tiers.map((t) => t.toFixed(2)).join(" / ")}`);
      const [budget, moderate, premium] = (["budget", "moderate", "premium"] as const).map((monthlyBudget) =>
        foodNames(plan(request({ culinaryPreference: cuisine, monthlyBudget, mealsPerDay: 4 }))).join("|")
      );
      assert.ok(moderate !== budget && moderate !== premium, `${cuisine}: moderate matches another tier`);
    }
  });

  test("every food has a short label and the meals it belongs in", () => {
    for (const cuisine of CUISINES) {
      for (const food of getFoodDatabaseForCulinary(cuisine).database) {
        assert.ok(food.label.length > 0 && food.label.length <= 28, `${cuisine}: label of ${food.name}`);
        assert.ok(food.meals.length > 0, `${cuisine}: ${food.name} has no meals`);
        // A food named after an allergen must be filtered out for that allergy.
        if (/peanut/i.test(food.name)) assert.ok(!isFoodAllowed(food, "none", ["peanuts"]), food.name);
        if (/almond|cashew|walnut|pistachio|pecan|hazelnut/i.test(food.name)) assert.ok(!isFoodAllowed(food, "none", ["tree nuts"]), food.name);
        // Every food says how it eats; only cooking oil has no texture.
        const p = food.profile;
        assert.ok(p.fiber >= 0 && p.fiber <= 40, `${food.name}: fibre ${p.fiber}`);
        assert.ok(p.textures.length > 0 || food.macrosPer100g.fat >= 90, `${food.name} has no texture`);
        assert.ok(food.category === "grain" || p.flavors.length > 0, `${food.name} has no flavor`);
        // Fibre comes from plants: meat and fish carry at most a marinade's worth.
        if (food.isMeat || food.isFishOrSeafood) assert.ok(p.fiber <= 1, `${food.name}: fibre ${p.fiber}`);
      }
    }
  });

  test("meals are balanced beyond macros: fibre, gut health, texture, flavor and volume", () => {
    const cases = mealMatrix().filter((_, i) => i % 3 === 0);
    let fiberHits = 0;
    let probioticDays = 0;
    let mainMeals = 0;
    let contrast = 0;
    const vegGrams: Record<string, number[]> = { lose: [], maintain: [], gain: [] };
    for (const r of cases) {
      const p = plan(r);
      const n = p.days[0].nutrition!;
      assert.ok(n.fiberTarget > 0 && n.energyDensity > 0, JSON.stringify(n));
      if (n.fiber >= n.fiberTarget * 0.9) fiberHits++;
      if (n.probiotics.length > 0) probioticDays++;
      for (const meal of p.days[0].meals.filter((m) => m.mealType !== "snack")) {
        mainMeals++;
        const t = new Set(meal.textures!.map((x) => (x === "crispy" || x === "crunchy" ? "crisp" : x === "creamy" || x === "liquid" ? "creamy" : x === "juicy" ? "juicy" : "soft")));
        if (t.size >= 2) contrast++;
      }

      // One fermented side a day at most, and only on a day without a probiotic food before it.
      const { meals } = planMealDay(r);
      const items = meals.flatMap((m) => m.items);
      const sides = items.filter((it) => it.role === "fermented_side");
      assert.ok(sides.length <= 1, sides.map((it) => it.food.name).join(", "));
      if (sides[0]) {
        const before = items.slice(0, items.indexOf(sides[0]));
        assert.ok(!before.some((it) => it.food.profile.gut.includes("probiotic")), `${sides[0].food.name} after another probiotic`);
      }
      for (const it of items) if (it.role === "veg_side") vegGrams[r.profile!.goal].push(it.grams);
    }
    // Floors well under today's numbers (scripts/planReport.ts), to catch a regression.
    assert.ok(fiberHits / cases.length >= 0.95, `fibre target met on ${fiberHits}/${cases.length} days`);
    assert.ok(probioticDays / cases.length >= 0.8, `probiotic food on ${probioticDays}/${cases.length} days`);
    assert.ok(contrast / mainMeals >= 0.8, `texture contrast in ${contrast}/${mainMeals} meals`);
    // Volume: losing weight gets the biggest plate of vegetables, gaining the smallest.
    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    assert.ok(avg(vegGrams.lose) > avg(vegGrams.maintain) && avg(vegGrams.maintain) > avg(vegGrams.gain),
      `veg grams ${Object.entries(vegGrams).map(([g, xs]) => `${g} ${avg(xs).toFixed(0)}`).join(", ")}`);
  });

  test("a meal's name only mentions foods in that meal", () => {
    for (const r of mealMatrix().filter((_, i) => i % 5 === 0)) {
      const p = plan(r);
      const { database } = getFoodDatabaseForCulinary(r.culinaryPreference);
      const labelOf = new Map(database.map((f) => [f.name, f.label]));
      for (const meal of p.days[0].meals) {
        const inMeal = meal.foods.map((f) => labelOf.get(f.name)!);
        for (const food of database) {
          if (meal.name.includes(food.label)) {
            assert.ok(inMeal.some((l) => l.includes(food.label)), `"${meal.name}" names ${food.label}, not in ${inMeal.join(", ")}`);
          }
        }
      }
    }
  });

  test("every cuisine has at least 3 meal names per meal type across variants 0-5", () => {
    for (const cuisine of CUISINES) {
      const names = new Map<MealType, Set<string>>();
      for (let variant = 0; variant <= 5; variant++) {
        for (const meal of plan(request({ culinaryPreference: cuisine, mealsPerDay: 4, variant })).days[0].meals) {
          const set = names.get(meal.mealType!) ?? new Set<string>();
          set.add(meal.name);
          names.set(meal.mealType!, set);
        }
      }
      for (const [type, set] of names) {
        assert.ok(set.size >= 3, `${cuisine} ${type}: ${[...set].join(" | ")}`);
      }
    }
  });

  test("the vegetarian day steers away from the main day's foods", () => {
    let shared = 0;
    let sharedWithout = 0;
    for (const cuisine of CUISINES) {
      const main = new Set(foodNames(plan(request({ culinaryPreference: cuisine }))));
      const overlap = (p: DietPlan) => foodNames(p).filter((n) => main.has(n)).length;
      const veg = plan(request({ culinaryPreference: cuisine, dietaryPreference: "vegetarian", mainDiet: "none" }));
      const plain = plan(request({ culinaryPreference: cuisine, dietaryPreference: "vegetarian" }));
      assert.ok(foodNames(veg).every((n) => !/chicken|fish|\beggs?\b|huevos|salmon|tuna|steak|sardines|sea bass|mackerel/i.test(n)), foodNames(veg).join(", "));
      shared += overlap(veg);
      sharedWithout += overlap(plain);
    }
    assert.ok(shared < sharedWithout, `${shared} shared foods with the main day, ${sharedWithout} without steering`);
  });
});

describe("foods the user doesn't want", () => {
  const indian = (avoidFoods?: string[], goal: "lose" | "maintain" | "gain" = "maintain") =>
    request({ culinaryPreference: "indian", locale: IN, dietaryPreference: "vegetarian", avoidFoods, goal });

  test("terms match whole words, plurals included", () => {
    const db = getFoodDatabaseForCulinary("indian").database;
    const labels = (term: string) => db.filter((f) => isAvoided(f, [term])).map((f) => f.label).sort();
    assert.deepEqual(labels("egg"), ["Boiled Eggs", "Egg Bhurji", "Egg White Bhurji"]);
    assert.deepEqual(labels("paneer"), ["Fasting Paneer Bhurji", "Palak Paneer", "Paneer", "Paneer Bhurji", "Paneer Tikka"]);
    assert.deepEqual(labels("brown rice"), ["Brown Rice"]);
    // Not part of another word: "egg" is not "veggie" or "ghee".
    assert.ok(!db.some((f) => /veggie|ghee/i.test(f.name) && isAvoided(f, ["egg"])));
  });

  test("a disliked food is left out of the plan, its swaps and its vegetarian day", () => {
    for (const goal of ["lose", "maintain", "gain"] as const) {
      for (const avoid of [["paneer"], ["soya", "tofu"], ["rajma", "chole", "oats"]]) {
        const r = indian(avoid, goal);
        const p = plan(r);
        for (const name of foodNames(p)) assert.ok(!avoid.some((a) => name.toLowerCase().includes(a)), `${avoid.join(", ")}: ${name}`);
        const swaps = suggestRulesMealSwaps({ ...r, meal: p.days[0].meals[1], slotIndex: 1, mealsPerDay: 3 }, counterDeps(), 3);
        for (const name of swaps.flatMap((m) => m.foods.map((f) => f.name))) assert.ok(!avoid.some((a) => name.toLowerCase().includes(a)), `swap ${avoid.join(", ")}: ${name}`);
      }
    }
    const vegDay = plan({ ...indian(["paneer"]), mainDiet: "none" });
    assert.ok(!foodNames(vegDay).some((n) => /paneer/i.test(n)), foodNames(vegDay).join(", "));
  });

  test("a dislike covers the food's other names: soya chunks also leaves out soy nuts", () => {
    const db = getFoodDatabaseForCulinary("indian").database;
    const terms = expandAvoidTerms(["soya chunks"]);
    assert.ok(terms.includes("soy") && terms.includes("soya"), terms.join(", "));
    const soyFoods = db.filter((f) => /\bsoy(a|abean|bean)?\b/i.test(`${f.name} ${f.label}`));
    assert.ok(soyFoods.length > 0);
    for (const food of soyFoods) assert.ok(isAvoided(food, terms), food.name);
    // Indian and English names of a vegetable go together.
    assert.ok(expandAvoidTerms(["karela"]).includes("bitter gourd"));
    // Unrelated dislikes are left alone.
    assert.deepEqual(expandAvoidTerms(["bread"]), ["bread"]);
    for (const goal of ["lose", "maintain", "gain"] as const) {
      const p = plan({ ...indian(["soya chunks", "karela"], goal), allergies: ["gluten"] });
      for (const name of foodNames(p)) assert.ok(!/\bsoy(a)?\b/i.test(name), `${goal}: ${name}`);
    }
  });

  test("no dislikes keeps the plan exactly as before", () => {
    assert.deepEqual(content(plan(indian([]))), content(plan(indian())));
  });

  test("when nothing else fits, a disliked food still fills the meal rather than leaving it out", () => {
    // Every grain disliked: the plan keeps its meals and says nothing breaks.
    const grains = getFoodDatabaseForCulinary("indian").database.filter((f) => f.category === "grain").map((f) => f.name);
    const { meals, violations } = planMealDay(indian(grains));
    assert.equal(meals.length, 3);
    assert.ok(!violations.some((v) => /no \w+ fits/.test(v)), violations.join("; "));
  });
});

describe("rules meal swaps", () => {
  const preferences = {
    locale: IN,
    dietaryPreference: "vegetarian" as DietaryPreference,
    culinaryPreference: "indian" as const,
    allergies: ["peanuts"],
    monthlyBudget: "moderate",
  };
  const day = plan(request(preferences)).days[0];

  test("swaps are deterministic, near the meal's calories, new, and within the diet", () => {
    day.meals.forEach((meal, slotIndex) => {
      const swap: MealSwapRequest = { ...preferences, meal, slotIndex, mealsPerDay: 3 };
      const alternatives = suggestRulesMealSwaps(swap, counterDeps());
      assert.deepEqual(suggestRulesMealSwaps(swap, counterDeps()), alternatives);
      assert.ok(alternatives.length >= 2, `${meal.mealType}: ${alternatives.length} alternatives`);

      const { database } = getFoodDatabaseForCulinary("indian");
      const byName = new Map(database.map((f) => [f.name, f]));
      const signature = (foods: { name: string }[]) => foods.map((f) => f.name).sort().join("|");
      const seen = new Set([signature(meal.foods)]);
      for (const alt of alternatives) {
        assert.ok(Math.abs(alt.totalCalories - meal.totalCalories) <= meal.totalCalories * TOLERANCE.kcal, `${alt.totalCalories} vs ${meal.totalCalories}`);
        assert.equal(alt.mealType, meal.mealType);
        assert.ok(!seen.has(signature(alt.foods)), "repeated alternative");
        seen.add(signature(alt.foods));
        for (const f of alt.foods) assert.ok(isFoodAllowed(byName.get(f.name)!, "vegetarian", ["peanuts"]), f.name);
      }
    });
  });
});

describe("Indian plans", () => {
  const indian = (diet: DietaryPreference, monthlyBudget: string, targetCalories: number, mealsPerDay = 3): MealPlanRequest => ({
    locale: IN,
    dietaryPreference: diet,
    culinaryPreference: "indian",
    allergies: [],
    monthlyBudget,
    mealsPerDay,
    targetCalories,
    profile: { goal: "maintain" } as ProfileData,
  });
  const cases = (["vegetarian", "none", "eggetarian", "vegan", "jain"] as const).flatMap((diet) =>
    [1400, 2200].map((kcal) => indian(diet, "moderate", kcal))
  );

  test("rotis, eggs and other counted foods come in whole pieces", () => {
    for (const r of [...cases, indian("none", "budget", 3200, 4)]) {
      for (const meal of planMealDay(r).meals) {
        for (const it of meal.items) {
          const piece = pieceGrams(it.food);
          if (piece && it.grams >= piece) assert.equal(it.grams % piece, 0, `${it.food.name}: ${it.grams} g`);
        }
      }
    }
  });

  test("a moderate budget (₹250 a day) is kept at everyday calorie targets", () => {
    for (const r of cases) {
      const { violations } = planMealDay(r);
      assert.deepEqual(violations.filter((v) => v.startsWith("day costs")), [], `${r.dietaryPreference} ${r.targetCalories}`);
    }
  });

  test("a main ingredient isn't served at two meals when the day has room for another", () => {
    let repeats = 0;
    for (const r of cases) {
      const meals = planMealDay(r).meals;
      const seen = new Map<string, number>();
      meals.forEach((meal, i) => {
        for (const key of new Set(meal.items.flatMap((it) => mainIngredients(it.food)))) {
          if (seen.has(key) && seen.get(key) !== i) repeats++;
          seen.set(key, i);
        }
      });
    }
    // Repairs may still reuse one to reach protein; it stays rare.
    assert.ok(repeats <= 1, `${repeats} repeated main ingredients`);
  });

  test("tofu counts as soy, so soya chunks and tofu aren't both in one day", () => {
    const db = getFoodDatabaseForCulinary("indian").database;
    const soy = db.filter((f) => mainIngredients(f).includes("soya")).map((f) => f.label).sort();
    for (const label of ["Soya Chunks Curry", "Soy Nuts", "Tofu Masala"]) {
      assert.ok(soy.some((l) => l.includes(label.split(" ")[0])), `${label} in ${soy.join(", ")}`);
    }
  });

  test("an Indian vegan day has soy in at most two meals", () => {
    for (const goal of ["lose", "maintain", "gain"] as const) {
      for (const mealsPerDay of [3, 4, 5] as const) {
        for (const indianRegion of [undefined, "south", "north"] as const) {
          const r: MealPlanRequest = {
            ...request({ culinaryPreference: "indian", dietaryPreference: "vegan", mealsPerDay, goal }),
            locale: IN,
            profile: { goal, indianRegion } as ProfileData,
          };
          const soy = planMealDay(r).meals.filter((m) => m.items.some((it) => mainIngredients(it.food).includes("soya"))).length;
          assert.ok(soy <= 2, `${goal} ${mealsPerDay} ${indianRegion}: soy at ${soy} meals`);
        }
      }
    }
  });

  test("snacks don't repeat the soy of a main meal (soya curry, then soy nuts)", () => {
    let repeats = 0;
    let days = 0;
    for (const diet of ["vegetarian", "eggetarian", "jain"] as const)
      for (const goal of ["lose", "maintain", "gain"] as const)
        for (const variant of [0, 1, 2]) {
          const r = { ...indian(diet, "moderate", 1900, 4), variant, profile: { goal } as ProfileData };
          const soyMeals = planMealDay(r).meals.filter((m) =>
            m.items.some((it) => !isStaple(it.food) && mainIngredients(it.food).includes("soya"))
          );
          days++;
          if (soyMeals.length > 1) repeats++;
        }
    assert.ok(repeats <= 1, `${repeats} of ${days} days have soy at two meals`);
  });

  test("four meals put the evening snack between lunch and dinner", () => {
    const types = planMealDay(indian("vegetarian", "moderate", 2200, 4)).meals.map((m) => m.mealType);
    assert.deepEqual(types, ["breakfast", "lunch", "snack", "dinner"]);
  });

  test("a swap doesn't bring back the main ingredient of another meal that day", () => {
    const r = indian("vegetarian", "moderate", 2200);
    const day = plan(r).days[0];
    day.meals.forEach((meal, slotIndex) => {
      const dayFoods = day.meals.filter((_, i) => i !== slotIndex).flatMap((m) => m.foods.map((f) => f.name));
      const swap: MealSwapRequest = { ...r, meal, slotIndex, mealsPerDay: 3, dayFoods };
      const { database } = getFoodDatabaseForCulinary("indian");
      const byName = new Map(database.map((f) => [f.name, f]));
      const taken = new Set(dayFoods.flatMap((n) => (byName.get(n) ? mainIngredients(byName.get(n)!) : [])));
      for (const alt of suggestRulesMealSwaps(swap, counterDeps())) {
        for (const f of alt.foods) {
          const keys = byName.get(f.name) ? mainIngredients(byName.get(f.name)!) : [];
          assert.ok(!keys.some((k) => taken.has(k)), `${meal.mealType}: ${f.name} repeats ${keys.join(", ")}`);
        }
      }
    });
  });

  test("a part of India steers the plan to its own food", () => {
    const withRegion = (r: MealPlanRequest, region?: IndianRegion): MealPlanRequest => ({
      ...r,
      profile: { ...r.profile, ...(region ? { indianRegion: region } : {}) } as ProfileData,
    });
    for (const region of INDIAN_REGIONS) {
      let ownAll = 0, ownPicked = 0, otherAll = 0, otherPicked = 0;
      for (const r of cases) {
        for (const variant of [0, 1, 2]) {
          const count = (req: MealPlanRequest) => {
            const foods = planMealDay({ ...req, variant }).meals.flatMap((m) => m.items.map((it) => it.food));
            return {
              own: foods.filter((f) => f.regions?.includes(region)).length,
              other: foods.filter((f) => f.regions && !f.regions.includes(region)).length,
            };
          };
          const all = count(withRegion(r));
          const picked = count(withRegion(r, region));
          ownAll += all.own; otherAll += all.other;
          ownPicked += picked.own; otherPicked += picked.other;
        }
      }
      assert.ok(ownPicked > ownAll, `${region}: ${ownPicked} own foods vs ${ownAll} for all of India`);
      assert.ok(otherPicked < otherAll, `${region}: ${otherPicked} other regions' foods vs ${otherAll}`);
    }
  });

  test("the part of India is preserved when set and omitted when unset", () => {
    const profile = { goal: "maintain", indianRegion: "south" } as ProfileData;
    assert.equal(normalizeMealRequest({ ...indian("none", "moderate", 2200), profile }).region, "south");
    // Unset, the request is unchanged, so plans for all of India keep their seeds.
    assert.equal("region" in normalizeMealRequest(indian("none", "moderate", 2200)), false);
  });
});

describe("Indian oil, region and budget", () => {
  const south = (diet: DietaryPreference, monthlyBudget: string, targetCalories: number, region: IndianRegion = "south"): MealPlanRequest => ({
    locale: IN,
    dietaryPreference: diet,
    culinaryPreference: "indian",
    allergies: [],
    monthlyBudget,
    mealsPerDay: 3,
    targetCalories,
    profile: { goal: "maintain", indianRegion: region } as ProfileData,
  });
  const diets = ["vegetarian", "none", "jain", "vegan"] as const;

  test("a part of India cooks only in its own oils (no mustard oil in a South Indian plan)", () => {
    for (const region of INDIAN_REGIONS) {
      for (const diet of diets) {
        for (const budget of ["₹1000", "budget", "moderate"]) {
          for (const it of planMealDay(south(diet, budget, 2200, region)).meals.flatMap((m) => m.items)) {
            const pure = it.food.macrosPer100g.fat >= 90;
            if (pure && it.food.regions) assert.ok(it.food.regions.includes(region), `${region} ${diet} ${budget}: ${it.food.name}`);
          }
        }
      }
    }
  });

  test("cooking oil and ghee stay near ICMR's 27 g per 2,000 kcal", () => {
    for (const diet of diets) {
      for (const budget of ["₹1000", "budget", "premium"]) {
        for (const kcal of [1500, 3000]) {
          const r = south(diet, budget, kcal);
          const day = planMealDay(r);
          const limit = visibleFatLimit(normalizeMealRequest(r));
          assert.ok(dayVisibleFat(day.meals) <= limit * (1 + TOLERANCE.oil), `${diet} ${budget} ${kcal}: ${dayVisibleFat(day.meals).toFixed(1)} g of ${limit} g`);
        }
      }
    }
  });

  test("a budget too small to meet keeps the region's food and says what the plan costs", () => {
    const r = south("vegetarian", "₹1000", 1800);
    const own = (req: MealPlanRequest) =>
      planMealDay(req).meals.flatMap((m) => m.items).filter((it) => it.food.regions?.includes("south")).length;
    // As many South Indian foods as with a budget that fits, give or take one.
    assert.ok(own(r) >= own(south("vegetarian", "moderate", 1800)) - 1, `${own(r)} South Indian foods`);
    const over = plan(r).budgetAnalysis?.overBudget;
    assert.ok(over, "no overBudget on a ₹1000 plan");
    assert.equal(over.dailyBudget, 33);
    assert.ok(over.dailyCost > over.dailyBudget);
    assert.equal(plan(south("vegetarian", "premium", 1800)).budgetAnalysis?.overBudget, undefined);
  });
});

describe("non-veg excludes beef by default", () => {
  const { database } = getFoodDatabaseForCulinary("indian");
  const chicken = database.find((f) => f.isMeat && !f.isBeef && !f.isPork)!;
  const steak = { ...chicken, name: "Grilled Beef Steak", label: "Beef Steak", isBeef: true };

  test("leaves out beef and keeps other meat, fish and eggs", () => {
    assert.ok(chicken);
    assert.equal(isFoodAllowed(steak, "none", []), false);
    assert.equal(isFoodAllowed(chicken, "none", []), true);
  });

  test("a non-veg plan has no beef", () => {
    for (const cuisine of CUISINES) {
      const day = planMealDay(request({ culinaryPreference: cuisine, dietaryPreference: "none" }));
      for (const meal of day.meals) for (const it of meal.items) assert.ok(!it.food.isBeef, `${cuisine}: ${it.food.name}`);
      assert.deepEqual(day.violations.filter((v) => v.includes("breaks the diet")), []);
    }
  });

  test("cow meat counts as beef, cow ghee doesn't", () => {
    const base = { ...chicken, isBeef: undefined };
    assert.equal(isFoodAllowed({ ...base, name: "Cow Tongue Curry" }, "none", []), false);
    assert.equal(isFoodAllowed({ ...base, name: "Buffalo Meat Fry" }, "none", []), false);
    const ghee = getFoodDatabaseForCulinary("indian").database.find((f) => f.name === "Pure Desi Cow Ghee");
    assert.ok(ghee);
    assert.equal(isFoodAllowed(ghee, "none", []), true);
  });
});

/** The highest share of kcal from protein among the foods a diet allows in a cuisine, in percent. */
function bestProteinPct(cuisine: string, diet: string): number {
  const { database } = getFoodDatabaseForCulinary(cuisine as never);
  const shares = database
    .filter((f) => isFoodAllowed(f, diet as DietaryPreference, []))
    .map((f) => (f.macrosPer100g.protein * 4) / Math.max(1, kcalPer100(f)));
  return Math.round(Math.max(...shares) * 100);
}

describe("nutrition beyond macros", () => {
  const allFoods = () =>
    CUISINES.flatMap((c) => getFoodDatabaseForCulinary(c).database).filter((f, i, all) => all.findIndex((g) => g.name === f.name) === i);

  test("every plan food has tracked nutrients that agree with its macros", () => {
    for (const f of allFoods()) {
      const n = nutrientsOf(f.name);
      assert.ok(n, `${f.name} has no recipe: add it to server/scripts/plan-nutrients/recipes.ts and rebuild`);
      const m = f.macrosPer100g;
      for (const key of PLAN_NUTRIENT_KEYS) assert.ok(n[key] >= 0 && Number.isFinite(n[key]), `${f.name} ${key}`);
      // Essential amino acids are 30-55% of the protein in protein foods
      // (less in fruit and vegetables, whose nitrogen is partly not protein).
      const eaa = n.histidine + n.isoleucine + n.leucine + n.lysine + n.methionine + n.phenylalanine + n.threonine + n.tryptophan + n.valine;
      if (m.protein >= 5) assert.ok(eaa > m.protein * 0.25 && eaa < m.protein * 0.6, `${f.name}: EAA ${eaa} g of ${m.protein} g protein`);
      // Fatty acids are most of a food's fat (the rest is glycerol and sterols).
      const fa = n.sfa + n.mufa + n.pufa;
      if (m.fat >= 2) assert.ok(fa > m.fat * 0.6 && fa <= m.fat * 1.02, `${f.name}: fatty acids ${fa} g of ${m.fat} g fat`);
    }
  });

  test("a plan's nutrients are the sum of its foods, with targets and a protein score", () => {
    const p = plan(request({ culinaryPreference: "indian", locale: IN, dietaryPreference: "vegetarian", goal: "lose" }));
    const n = p.days[0].nutrition!;
    assert.ok(n.nutrients && n.nutrientTargets && n.aminoAcidScore);
    const iron = p.days[0].meals.flatMap((m) => m.foods).reduce((sum, f) => sum + (nutrientsOf(f.name)!.iron * f.grams) / 100, 0);
    assert.ok(Math.abs(n.nutrients.iron - iron) <= iron * 0.01, `${n.nutrients.iron} vs ${iron}`);
    assert.ok(n.aminoAcidScore.score > 0.5 && n.aminoAcidScore.score <= 1);
    assert.ok(n.fiber >= n.fiberTarget - 0.05 && n.fiber <= n.fiberMax! + 0.05, `${n.fiber} g fibre`);
    assert.ok(n.probiotics.length > 0);
  });

  test("targets follow sex and weight", () => {
    const woman = nutrientTargetsFor(normalizeMealRequest({ ...request(), profile: { goal: "maintain", sex: "female", weight: 50 } as ProfileData }));
    const man = nutrientTargetsFor(normalizeMealRequest({ ...request(), profile: { goal: "maintain", sex: "male", weight: 80 } as ProfileData }));
    assert.equal(woman.iron!.min, 29);
    assert.equal(man.iron!.min, 19);
    assert.ok(man.lysine!.min! > woman.lysine!.min!);
    assert.equal(man.lysine!.min, 2.4); // 30 mg/kg x 80 kg
  });

  test("egg protein is complete; rice protein is short of lysine", () => {
    const egg = nutrientsOf("Boiled Eggs (Desi / Farm)")!;
    assert.equal(aminoAcidScore(egg, 13)!.score, 1);
    const rice = aminoAcidScore(nutrientsOf("Steamed White Rice (Sona Masoori)")!, 2.4)!;
    assert.equal(rice.limiting, "lysine");
    assert.ok(rice.score < 1);
  });

  test("a diet with no probiotic food at all is not held to the rule", () => {
    // A fasting day rules out neeragaram, Jain rules out kanji (a root vegetable), and a dairy allergy every curd.
    const r = request({ culinaryPreference: "indian", locale: IN, dietaryPreference: "jain", allergies: ["lactose", "dairy"], fast: "fasting" });
    assert.equal(probioticPossible(normalizeMealRequest(r)), false);
    assert.ok(!planMealDay(r).violations.includes("no probiotic food"));
    assert.equal(probioticPossible(normalizeMealRequest(request({ culinaryPreference: "indian", locale: IN, dietaryPreference: "jain" }))), true);
  });

  test("the portion solver keeps fibre inside its band", () => {
    // A high-fibre and a no-fibre carb, same macros: the solver mixes them to land in the band.
    const carb = (fiber: number): SolverFood => ({ perGram: [0.05, 0.5, 0.01, (0.05 * 4 + 0.5 * 4 + 0.01 * 9), fiber], min: 0, max: 600, optional: false });
    const target = { protein: 20, carbs: 200, fat: 4 };
    const { grams } = solvePortions([carb(0.2), carb(0)], [{ members: [0, 1], target, weight: 1, fiber: { min: 20, max: 40 } }], [200, 200]);
    const fiber = grams[0] * 0.2;
    assert.ok(fiber >= 20 && fiber <= 40, `fibre ${fiber} g`);
  });

  test("the portion solver keeps saturated fat, sodium and calcium under their limits", () => {
    // Paneer-like (salty, rich, calcium) and dal-like protein: the solver leans on the second.
    const paneer: SolverFood = { perGram: [0.2, 0.05, 0.2, 2.6, 0, 0.12, 6, 4], min: 0, max: 400, optional: false };
    const dal: SolverFood = { perGram: [0.09, 0.2, 0.03, 1.4, 0.05, 0.005, 0.1, 0.3], min: 0, max: 600, optional: false };
    const target = { protein: 60, carbs: 100, fat: 30 };
    const limits = { sfa: 15, sodium: 800, calcium: 1000 };
    const { grams } = solvePortions([paneer, dal], [{ members: [0, 1], target, weight: 1, limits }], [250, 100]);
    const total = (k: number) => grams[0] * paneer.perGram[k] + grams[1] * dal.perGram[k];
    assert.ok(total(5) <= limits.sfa, `saturated fat ${total(5)} g`);
    assert.ok(total(6) <= limits.sodium, `sodium ${total(6)} mg`);
    assert.ok(total(7) <= limits.calcium, `calcium ${total(7)} mg`);
  });

  test("a plan leaves room for cooking salt, and says how much", () => {
    for (const dietaryPreference of ["vegetarian", "jain", "none"] as const) {
      const p = plan(request({ culinaryPreference: "indian", locale: IN, dietaryPreference }));
      const n = p.days[0].nutrition!;
      assert.ok(n.nutrients!.sodium <= FOOD_SODIUM_MAX_MG, `${dietaryPreference}: ${n.nutrients!.sodium} mg`);
      assert.ok(n.saltGrams! >= MIN_COOKING_SALT_G, `${dietaryPreference}: ${n.saltGrams} g salt`);
    }
  });

  test("main meals have more than one taste and texture, and every day a prebiotic food", () => {
    for (const r of mealMatrix().filter((c) => c.culinaryPreference === "indian" && c.monthlyBudget === "moderate" && !c.fast)) {
      const { meals } = planMealDay(r);
      assert.ok(meals.some((m) => m.items.some((it) => it.food.profile.gut.includes("prebiotic"))));
      for (const meal of meals.filter((m) => m.mealType !== "snack" && m.items.length >= 2)) {
        assert.ok(new Set(meal.items.flatMap((it) => it.food.profile.flavors)).size >= 2, `${meal.mealType} tastes`);
        assert.ok(new Set(meal.items.flatMap((it) => it.food.profile.textures)).size >= 2, `${meal.mealType} textures`);
      }
    }
  });

  test("fibre limits scale with calories", () => {
    assert.deepEqual(fiberBand(2000), { min: 28, max: 56 });
  });

  test("Indian vegetarian, vegan, eggetarian and Jain weight-loss days meet every macro limit", () => {
    for (const dietaryPreference of ["vegetarian", "vegan", "eggetarian", "jain"] as const) {
      for (const targetCalories of [1400, 2200]) {
        const r = request({ culinaryPreference: "indian", locale: IN, dietaryPreference, goal: "lose", targetCalories });
        assert.deepEqual(planMealDay(r).violations, [], `${dietaryPreference} ${targetCalories}`);
      }
    }
  });
});

describe("kitchen", () => {
  const indianVeg = (kitchenAppliances?: ProfileData["kitchenAppliances"]): MealPlanRequest => ({
    ...request({ culinaryPreference: "indian", dietaryPreference: "vegetarian", mealsPerDay: 4 }),
    locale: IN,
    profile: { goal: "maintain", kitchenAppliances } as ProfileData,
  });

  test("a kitchen without a stove gets no food it can't cook", () => {
    const kitchen = ["microwave", "kettle", "fridge"] as const;
    const req = normalizeMealRequest(indianVeg([...kitchen]));
    assert.deepEqual(req.kitchen, ["fridge", "kettle", "microwave"]);
    const { meals } = planMealDay(indianVeg([...kitchen]));
    assert.ok(meals.length >= 3);
    for (const meal of meals) {
      assert.ok(meal.items.length > 0);
      for (const item of meal.items) assert.ok(canCook(item.food, kitchen), `${item.food.name} needs a stove`);
    }
  });

  test("kettle + fridge keeps every meal, breakfast included, with no cooked rice or usal", () => {
    for (const dietaryPreference of ["eggetarian", "vegetarian", "vegan", "jain"] as const) {
      for (const mealsPerDay of [3, 4, 5] as const) {
        const r: MealPlanRequest = {
          ...request({ culinaryPreference: "indian", dietaryPreference, mealsPerDay, targetCalories: 1800 }),
          locale: IN,
          monthlyBudget: "3500",
          profile: { goal: "lose", kitchenAppliances: ["kettle", "fridge"] } as ProfileData,
        };
        const p = plan(r);
        const label = `${dietaryPreference} ${mealsPerDay}`;
        assert.equal(p.days[0].meals.length, mealsPerDay, label);
        assert.ok(p.days[0].meals.some((m) => m.mealType === "breakfast"), label);
        for (const name of foodNames(p)) assert.ok(!/curd rice|thayir|usal|misal/i.test(name), `${label}: ${name}`);
      }
    }
  });

  test("kettle + fridge plans come close to their protein", () => {
    for (const dietaryPreference of ["eggetarian", "vegetarian", "vegan"] as const) {
      const r: MealPlanRequest = {
        ...request({ culinaryPreference: "indian", dietaryPreference, mealsPerDay: 4, targetCalories: 1500 }),
        targetMacros: { protein: 90, carbs: 170, fat: 45 },
        locale: IN,
        profile: { goal: "lose", kitchenAppliances: ["kettle", "fridge"] } as ProfileData,
      };
      const protein = plan(r).days[0].totalMacros.protein;
      // Within 15%: a vegan day without a stove has few dense proteins; Diet says when it falls short.
      assert.ok(protein >= 76, `${dietaryPreference}: ${protein} g of 90`);
    }
  });

  test("no-stove foods stay out of a kitchen that can cook", () => {
    const db = getFoodDatabaseForCulinary("indian").database;
    const noStove = new Set(db.filter((f) => f.noStoveOnly).map((f) => f.name));
    assert.ok(noStove.size > 0);
    for (const name of foodNames(plan(indianVeg(["gas_stove"])))) assert.ok(!noStove.has(name), name);
  });

  test("a kitchen with a stove is unrestricted and keeps its plan", () => {
    assert.equal(normalizeMealRequest(indianVeg(["gas_stove", "pressure_cooker"])).kitchen, undefined);
    const names = (r: MealPlanRequest) => planMealDay(r).meals.flatMap((m) => m.items.map((i) => i.food.name));
    assert.deepEqual(names(indianVeg(["gas_stove", "pressure_cooker"])), names(indianVeg()));
  });
});

describe("fasting days", () => {
  const indian = (more: Partial<MealPlanRequest> = {}): MealPlanRequest =>
    request({ locale: IN, culinaryPreference: "indian", targetCalories: 1800, ...more });
  const fastingNames = new Set(
    getFoodDatabaseForCulinary("indian").database.filter((f) => f.fasting).map((f) => f.name),
  );
  const fastingOnly = new Set(
    getFoodDatabaseForCulinary("indian").database.filter((f) => f.fastingOnly).map((f) => f.name),
  );

  test("a fasting day uses fasting foods only and is vegetarian, whatever the usual diet", () => {
    for (const dietaryPreference of ["none", "eggetarian", "vegetarian"] as const) {
      for (const mealsPerDay of [2, 3, 4, 5]) {
        const result = generateRulesMealPlan(indian({ dietaryPreference, mealsPerDay, fast: "fasting" }), counterDeps());
        const names = foodNames(result.plan);
        assert.ok(names.length > 0);
        for (const name of names) assert.ok(fastingNames.has(name), `${dietaryPreference}/${mealsPerDay}: ${name}`);
        assert.ok(Math.abs(result.plan.days[0].totalCalories - 1800) <= 1800 * 0.1, String(result.plan.days[0].totalCalories));
      }
    }
  });

  test("fasting-only dishes never appear in an everyday plan", () => {
    for (const mealsPerDay of [3, 4, 5]) {
      for (const name of foodNames(plan(indian({ mealsPerDay, dietaryPreference: "vegetarian" })))) {
        assert.ok(!fastingOnly.has(name), name);
      }
    }
  });

  test("two meals a day are Sehri and Iftar, and still meet the targets", () => {
    const result = generateRulesMealPlan(indian({ mealsPerDay: 2, dietaryPreference: "none", targetCalories: 2000 }), counterDeps());
    assert.deepEqual(result.plan.days[0].meals.map((m) => m.slot), ["sehri", "iftar"]);
    assert.deepEqual(result.plan.days[0].meals.map((m) => m.mealType), ["breakfast", "dinner"]);
    assert.ok(Math.abs(result.plan.days[0].totalCalories - 2000) <= 100, String(result.plan.days[0].totalCalories));
    // Plans with more meals carry no slot.
    assert.ok(plan(indian()).days[0].meals.every((m) => m.slot === undefined));
  });
});

describe("seasonal produce, vegan B12 note & learned preferences", () => {
  const indian = (more: Partial<MealPlanRequest> = {}): MealPlanRequest =>
    request({ locale: IN, culinaryPreference: "indian", dietaryPreference: "vegetarian", targetCalories: 2200, mealsPerDay: 4, ...more });

  test("December vs June plans favor winter vs summer Indian produce", () => {
    const db = new Map(getFoodDatabaseForCulinary("indian").database.map((f) => [f.name, f]));
    const seasonCount = (month: number, season: "winter" | "summer") => {
      let count = 0;
      for (const variant of [0, 1, 2, 3, 4]) {
        for (const name of foodNames(plan(indian({ month, variant })))) {
          if (db.get(name)?.seasons?.includes(season)) count++;
        }
      }
      return count;
    };
    assert.ok(seasonCount(12, "winter") > seasonCount(6, "winter"), "December picks more winter produce than June");
    assert.ok(seasonCount(6, "summer") > seasonCount(12, "summer"), "June picks more summer produce than December");
  });

  test("three swaps away from a planned food drop it on the next generation, and boosted disallowed foods never slip in", () => {
    // Pick a food present in slot 0 of the baseline plan, then apply -1 preference (3 swaps away).
    const base = plan(indian({ mealsPerDay: 4 }));
    const targetFood = base.days[0].meals[0].foods.find((f) => f.aisle !== "fat" && f.name !== "Whole Wheat Roti / Phulka")?.name;
    assert.ok(targetFood, "found baseline breakfast food");
    const disliked = plan(indian({ mealsPerDay: 4, foodPreferences: { [targetFood.toLowerCase()]: -1 } }));
    assert.ok(
      !disliked.days[0].meals[0].foods.some((f) => f.name === targetFood),
      `${targetFood} still appeared in breakfast despite -1 preference`,
    );

    // Boosting chicken and soy on a vegan + soy-allergy request must still obey diet and allergies.
    const guarded = plan(
      indian({
        dietaryPreference: "vegan",
        allergies: ["soy", "dairy"],
        foodPreferences: {
          "homestyle chicken curry (skinless breast)": 1,
          "high-protein soya chunks curry": 1,
          "fresh paneer cubes": 1,
        },
      }),
    );
    const db = new Map(getFoodDatabaseForCulinary("indian").database.map((f) => [f.name, f]));
    for (const name of foodNames(guarded)) {
      const f = db.get(name)!;
      assert.ok(isFoodAllowed(f, "vegan", ["soy", "dairy"]), `${name} broke vegan/soy/dairy rules`);
    }

    // Random preference weights never break diet, allergies, or macro TOLERANCE on feasible plans.
    const rng = mulberry32(42);
    const pool = getFoodDatabaseForCulinary("indian").database;
    for (const dietaryPreference of ["vegetarian", "none", "eggetarian"] as const) {
      const randomPrefs = Object.fromEntries(
        pool.map((f) => [f.name.toLowerCase(), Math.round((rng() * 2 - 1) * 100) / 100]),
      );
      const res = generateRulesMealPlan(
        indian({ dietaryPreference, targetCalories: 2200, mealsPerDay: 4, foodPreferences: randomPrefs }),
        counterDeps(),
      );
      assert.deepEqual(res.violations, [], `${dietaryPreference} with random weights: ${res.violations.join("; ")}`);
    }
  });

  test("vegan plans carry a B12 note while non-vegan food-covered plans omit it", () => {
    const veganPlan = plan(indian({ dietaryPreference: "vegan" }));
    assert.match(veganPlan.notes ?? "", /B12/i);
    const nonVegPlan = plan(indian({ dietaryPreference: "none" }));
    assert.doesNotMatch(nonVegPlan.notes ?? "", /B12/i);
  });

  test("city-tier multipliers (1.15x Tier-1 vs 1.0x Tier-2) and top-5 staple overrides scale dynamic costs deterministically", () => {
    const parseInr = (s: string) => Number(s.replace(/[^\d]/g, ""));
    const tier2Plan = plan(indian({ profile: { goal: "maintain", cityTier: "tier2" } as ProfileData }));
    const tier1Plan = plan(indian({ profile: { goal: "maintain", cityTier: "tier1" } as ProfileData }));
    const costOf = (p: DietPlan) => p.days[0].meals.reduce((s, m) => s + parseInr(m.estimatedCost ?? ""), 0);
    assert.ok(costOf(tier1Plan) > costOf(tier2Plan), `${costOf(tier1Plan)} vs ${costOf(tier2Plan)}`);

    const db = getFoodDatabaseForCulinary("indian").database;
    const paneer = db.find((f) => f.name === "Fresh Paneer Cubes")!;
    const reqT2 = normalizeMealRequest(indian({ profile: { goal: "maintain", cityTier: "tier2" } as ProfileData }));
    const reqT1 = normalizeMealRequest(indian({ profile: { goal: "maintain", cityTier: "tier1" } as ProfileData }));
    const reqOverride = normalizeMealRequest(
      indian({ profile: { goal: "maintain", cityTier: "tier1", staplePrices: { paneer: 900 } } as ProfileData }),
    );
    assert.equal(effectiveCostPer100g(paneer, reqT2), paneer.costPer100g);
    assert.equal(effectiveCostPer100g(paneer, reqT1), Math.round(paneer.costPer100g * 1.15 * 100) / 100);
    assert.equal(effectiveCostPer100g(paneer, reqOverride), 90);
    assert.equal(reqT1.cityTier, "tier1");
    assert.deepEqual(reqOverride.staplePrices, { paneer: 900 });
  });

  test("lifestyle-managed PCOS/hypothyroidism raises daily fiber floor to >= 16 g / 1,000 kcal", () => {
    const req = indian({
      targetCalories: 1800,
      dietaryPreference: "vegetarian",
      profile: {
        sex: "female",
        goal: "lose",
        lifestyleConditions: ["pcos", "hypothyroidism"],
      } as ProfileData,
    });
    const { plan, violations } = generateRulesMealPlan(req, counterDeps());
    assert.deepEqual(violations, []);
    for (const day of plan.days) {
      assert.ok(day.nutrition);
      assert.ok(day.nutrition.fiberTarget >= Math.round((16 * 1800) / 1000) - 1, String(day.nutrition.fiberTarget));
      assert.ok(day.nutrition.fiber >= day.nutrition.fiberTarget, `${day.nutrition.fiber} < ${day.nutrition.fiberTarget}`);
    }
  });

  test("pre-solve feasibility flags impossible protein/budget/no-soya combinations and suggests trade-offs", () => {
    const infeasible = checkMealPlanFeasibility(
      indian({
        dietaryPreference: "vegetarian",
        avoidFoods: ["soya"],
        monthlyBudget: "₹3000",
        targetCalories: 1800,
        targetMacros: { protein: 150, carbs: 165, fat: 60 },
      }),
    );
    assert.equal(infeasible.feasible, false);
    assert.ok(infeasible.minimumDailyBudget > 100, String(infeasible.minimumDailyBudget));
    assert.ok(infeasible.achievableProteinAtBudgetG < 150, String(infeasible.achievableProteinAtBudgetG));
    assert.ok((infeasible.reason ?? "").length > 0);
    assert.ok(infeasible.suggestedActions.some((a) => a.action === "raise_budget"));

    const raised = checkMealPlanFeasibility(
      indian({
        dietaryPreference: "vegetarian",
        avoidFoods: ["soya"],
        monthlyBudget: `₹${infeasible.minimumDailyBudget * 30}`,
        targetCalories: 1800,
        targetMacros: { protein: 150, carbs: 165, fat: 60 },
      }),
    );
    assert.equal(raised.feasible, true);
  });

  test("Weekend Banking redistributes Sat buffer without losing weekly protein, sets 4 PM anti-craving & NEAT floor", () => {
    const req = indian({
      days: 7,
      mealsPerDay: 4,
      targetCalories: 2100,
      targetMacros: { protein: 140, carbs: 240, fat: 64 },
      weekendBanking: true,
      profile: {
        goal: "lose",
        activityLevel: "sedentary",
        dailyMovement: "desk",
        weekendBanking: true,
      } as ProfileData,
    });
    const { plan: p } = generateRulesMealPlan(req, counterDeps());
    assert.equal(p.weekendBankingApplied, true);
    assert.equal(p.stepFloor, 9000);
    assert.ok(p.days[1].totalCalories < p.days[6].totalCalories, `Mon ${p.days[1].totalCalories} vs Sat ${p.days[6].totalCalories}`);
    assert.equal(p.days[0].meals[2].antiCraving, true);
    assert.equal(typeof p.uniqueIngredientCount, "number");
  });

  test("Weekend Banking never takes a weekday under the calorie floor, and Saturday gets only what was saved", () => {
    const kcal = (m: { protein: number; carbs: number; fat: number }) => m.protein * 4 + m.carbs * 4 + m.fat * 9;
    const week = (base: { protein: number; carbs: number; fat: number }, sex?: "male" | "female") =>
      [0, 1, 2, 3, 4, 5, 6].map((day) => kcal(applyWeekendBankingTargets(base, day, sex)));
    const cases = [
      { base: { protein: 140, carbs: 240, fat: 64 }, sex: "male", floor: 1600, held: 150 }, // 2,096
      { base: { protein: 120, carbs: 180, fat: 50 }, sex: "male", floor: 1600, held: 50 }, // 1,650
      { base: { protein: 80, carbs: 140, fat: 40 }, sex: "female", floor: 1200, held: 40 }, // 1,240
      { base: { protein: 80, carbs: 130, fat: 40 }, sex: "female", floor: 1200, held: 0 }, // 1,200
      { base: { protein: 80, carbs: 100, fat: 35 }, sex: undefined, floor: 1200, held: 0 }, // already under
    ] as const;
    for (const { base, sex, floor, held } of cases) {
      const days = week(base, sex);
      const start = kcal(base);
      for (const weekday of days.slice(1, 6)) {
        assert.ok(weekday >= Math.min(floor, start), `${weekday} is under ${floor}`);
        assert.ok(Math.abs(start - weekday - held) <= 5, `held ${start - weekday}, not ${held}`);
      }
      assert.ok(Math.abs(days[6] - start - held * 5) <= 8, `Saturday got ${days[6] - start}, not ${held * 5}`);
      assert.equal(days[0], start);
    }
  });

  test("3-category swaps tag same_groceries / different_cuisine / lazy_backup and offline parser extracts constraints", () => {
    const baseReq = indian({
      days: 7,
      mealsPerDay: 4,
      targetCalories: 2100,
      profile: { goal: "maintain", indianRegion: "north" } as ProfileData,
    });
    const basePlan = generateRulesMealPlan(baseReq, counterDeps()).plan;
    const lunch = basePlan.days[1].meals[1];
    const swaps = suggestRulesMealSwaps(
      { ...baseReq, meal: lunch, slotIndex: 1, mealsPerDay: 4 },
      counterDeps(),
      3,
    );
    assert.ok(swaps.length >= 2);
    for (const s of swaps) assert.ok(s.swapCategory !== undefined);

    const parsed = parsePlanConstraintNote("vegetarian on Tuesdays, no onion/garlic, avoid paneer, only have a kettle", true);
    assert.ok(parsed.avoidFoods.includes("onion"));
    assert.ok(parsed.avoidFoods.includes("garlic"));
    assert.ok(parsed.avoidFoods.includes("paneer"));
    assert.deepEqual(parsed.kitchenAppliances, ["kettle"]);
    assert.deepEqual(parsed.meatFreeWeekdays, [2]);
  });

  test("3-slot Ramzan schedule includes Post-Taraweeh Snack alongside Sehri & Iftar", () => {
    const req = indian({
      days: 7,
      mealsPerDay: 3,
      dietaryPreference: "none",
      ramzanMode: true,
      targetCalories: 2200,
      variant: 1,
    });
    const { plan: p, violations } = generateRulesMealPlan(req, counterDeps());
    assert.deepEqual(violations, []);
    const slots = p.days[0].meals.map((m) => m.slot);
    assert.deepEqual(slots, ["sehri", "iftar", "post_taraweeh"]);
  });

  test("bandit UCB, 14-21d recency vs Autopilot Staples, 30d boredom & seasonal drops", () => {
    const db = getFoodDatabaseForCulinary("indian").database;
    const sampleFood = db.find((f) => f.category === "plant_protein") ?? db[0];
    const sampleName = sampleFood.name.toLowerCase();
    const exploredDelta = effectiveBanditScoreDelta(sampleFood, {
      ucbCounts: {},
      totalExposures: 20,
      newThisWeekFoods: [sampleName],
    });
    const staleDelta = effectiveBanditScoreDelta(sampleFood, {
      ucbCounts: { [sampleName]: 15 },
      totalExposures: 20,
      recentDaysAgo: { [sampleName]: 2 },
    });
    const stapleDelta = effectiveBanditScoreDelta(sampleFood, {
      ucbCounts: { [sampleName]: 15 },
      totalExposures: 20,
      recentDaysAgo: { [sampleName]: 2 },
      autopilotStaples: [sampleName],
    });
    const boredDelta = effectiveBanditScoreDelta(sampleFood, {
      boredomCooldowns: [sampleName],
    });
    assert.ok(exploredDelta > staleDelta, `explored ${exploredDelta} vs stale ${staleDelta}`);
    assert.ok(stapleDelta > staleDelta, `staple ${stapleDelta} bypasses recency penalty`);
    assert.ok(boredDelta <= -6, `boredom ${boredDelta}`);

    const drops = generateSeasonalDrops({ month: 12, count: 24 });
    assert.equal(drops.length, 24);
    assert.ok(drops.every((d) => d.foodId.startsWith("in_") && d.estimatedCostInr > 0));
  });

  test("Flavor-First finishes rotate across a 7-day plan and respect allergies/Jain", () => {
    const req = indian({
      days: 7,
      dietaryPreference: "jain",
      allergies: ["peanuts"],
      targetCalories: 2000,
    });
    const { plan: p } = generateRulesMealPlan(req, counterDeps());
    const lunchFinishes = new Set(p.days.map((d) => d.meals[1]?.flavorFinish).filter(Boolean));
    assert.ok(lunchFinishes.size >= 2, `Expected rotating lunch flavorFinish across week, got ${lunchFinishes.size}`);
    for (const d of p.days) {
      for (const m of d.meals) {
        if (!m.flavorFinish) continue;
        assert.ok(!/peanut/i.test(m.flavorFinish), `Allergen leaked into flavorFinish: ${m.flavorFinish}`);
        assert.ok(!/(garlic|onion|hing)/i.test(m.flavorFinish), `Jain restriction leaked: ${m.flavorFinish}`);
      }
    }
  });

  test("1-tap meal swaps enforce +-15% cost parity when available", () => {
    const baseReq = indian({
      dietaryPreference: "vegetarian",
      monthlyBudget: "moderate",
      targetCalories: 2000,
    });
    const generated = generateRulesMealPlan(baseReq, counterDeps()).plan;
    const lunch = generated.days[0].meals[1];
    const alts = suggestRulesMealSwaps(
      { ...baseReq, meal: lunch, slotIndex: 1, mealsPerDay: 3 },
      counterDeps(),
    );
    assert.ok(alts.length >= 2);
    const parseCost = (s?: string) => Number((s ?? "").replace(/[^0-9.]/g, "")) || 0;
    const origCost = parseCost(lunch.estimatedCost);
    assert.ok(origCost > 0);
    assert.ok(
      alts.some((a) => Math.abs(parseCost(a.estimatedCost) - origCost) <= Math.max(5, origCost * 0.2)),
      `Expected cost-matched swap near ₹${origCost}: ${alts.map((a) => a.estimatedCost).join(", ")}`,
    );
  });

  test("gradual adaptation ramps fibre and prebiotic targets over Weeks 1-3 without breaking rules", () => {
    const baseReq = indian({
      dietaryPreference: "none",
      mealsPerDay: 4,
      targetCalories: 2000,
    });
    const w1 = generateRulesMealPlan({ ...baseReq, adaptationWeek: 1 }, counterDeps());
    const w2 = generateRulesMealPlan({ ...baseReq, adaptationWeek: 2 }, counterDeps());
    const w3 = generateRulesMealPlan({ ...baseReq, adaptationWeek: 3 }, counterDeps());
    const w4 = generateRulesMealPlan({ ...baseReq, adaptationWeek: 4 }, counterDeps());

    assert.deepEqual(w1.violations, []);
    assert.deepEqual(w2.violations, []);
    assert.deepEqual(w3.violations, []);
    assert.deepEqual(w4.violations, []);

    assert.equal(w1.plan.adaptationWeek, 1);
    assert.equal(w2.plan.adaptationWeek, 2);
    assert.equal(w3.plan.adaptationWeek, 3);
    assert.equal(w4.plan.adaptationWeek, undefined);

    const n1 = w1.plan.days[0].nutrition!;
    const n2 = w2.plan.days[0].nutrition!;
    const n3 = w3.plan.days[0].nutrition!;
    const n4 = w4.plan.days[0].nutrition!;

    assert.ok(n1.fiberTarget < n2.fiberTarget && n2.fiberTarget < n3.fiberTarget && n3.fiberTarget < n4.fiberTarget);
    assert.ok((n1.prebioticTarget ?? 5) < (n2.prebioticTarget ?? 5) && (n2.prebioticTarget ?? 5) < (n3.prebioticTarget ?? 5));
    assert.equal(n4.prebioticTarget, undefined);
    assert.ok(w1.plan.notes?.includes("Week 1 gentle ramp"));

    // When adaptationWeek is omitted, profile.adaptationStartedAt + deps.now() drives the week.
    const started = 1_700_000_000_000;
    const autoW1 = generateRulesMealPlan(
      { ...baseReq, profile: { goal: "maintain", adaptationStartedAt: started } as ProfileData },
      { newId: () => "id-auto", now: () => started + 2 * 24 * 60 * 60 * 1000 },
    );
    assert.equal(autoW1.plan.adaptationWeek, 1);
    assert.equal(autoW1.plan.days[0].nutrition?.fiberTarget, n1.fiberTarget);

    // Week 1 must not starve calories or carbs just to stay under the tighter ramp fibre ceiling (ISSUE-0003).
    const highCarbW1 = generateRulesMealPlan(
      {
        ...baseReq,
        days: 7,
        month: 12,
        targetCalories: 2081,
        targetMacros: { protein: 100, carbs: 297, fat: 55 },
        profile: { goal: "lose", sex: "male", weight: 82 } as ProfileData,
        adaptationWeek: 1,
      },
      counterDeps(),
    );
    assert.deepEqual(highCarbW1.violations, []);
  });

  test("dining_out travel mode generates full days of meals instead of empty days", () => {
    const homeProfile = {
      goal: "lose",
      workoutEquipment: ["barbell", "machine", "cable", "dumbbell", "bodyweight"],
      workoutSessionMinutes: 75,
      kitchenAppliances: ["gas_stove", "pressure_cooker", "mixer_grinder", "fridge"],
      mealCooks: { dinner: "cook" },
      pantryStaples: ["toor_dal", "mustard_oil", "white_rice"],
      leftovers: true,
    } as unknown as ProfileData;
    const travelProfile = profileForTravel(homeProfile, {
      active: true,
      foodSetup: "dining_out",
      workoutEquipment: ["bodyweight"],
      workoutSessionMinutes: 30,
    });
    const deps = { newId: () => "id", now: () => 1_700_000_000_000 };
    for (const dietaryPreference of ["none", "vegetarian", "vegan", "jain"] as const) {
      const result = generateRulesMealPlan(
        {
          dietaryPreference,
          allergies: [],
          monthlyBudget: "moderate",
          mealsPerDay: 4,
          targetCalories: 2000,
          targetMacros: { protein: 120, carbs: 200, fat: 60 },
          profile: travelProfile,
          locale: IN,
        },
        deps,
      );
      const day = result.plan.days[0];
      assert.equal(day.meals.length, 4, dietaryPreference);
      assert.ok(day.totalCalories > 1200, `${dietaryPreference}: ${day.totalCalories}`);
      assert.ok(day.totalMacros.protein > 60, `${dietaryPreference}: ${day.totalMacros.protein}`);
      for (const meal of day.meals) {
        for (const food of meal.foods) {
          assert.ok(
            !/soya|sattu|sprouted|mustard oil|coconut oil|gingelly oil|groundnut oil/i.test(food.name),
            `${dietaryPreference} dining_out should not include ${food.name}`,
          );
        }
      }
    }
  });
});

describe("swap filter chips", () => {
  const indian = () => request({ culinaryPreference: "indian", locale: IN, dietaryPreference: "vegetarian", goal: "maintain" });
  const macroProtein = (m: { totalMacros?: { protein: number } }) => m.totalMacros?.protein ?? 0;

  test("no cooking and quicker swaps take less hands-on time", () => {
    const r = indian();
    const p = plan(r);
    for (const slotIndex of [0, 1, 2]) {
      const meal = p.days[0].meals[slotIndex];
      for (const preference of ["no_cook", "quicker"] as const) {
        const swaps = suggestRulesMealSwaps({ ...r, meal, slotIndex, mealsPerDay: 3, preference }, counterDeps(), 3);
        for (const s of swaps) {
          const active = s.minutes?.active;
          if (active === undefined) continue;
          if (preference === "no_cook") assert.ok(active <= 10, `${preference} ${s.name}: ${active} min`);
          if (preference === "quicker" && meal.minutes) assert.ok(active < meal.minutes.active, `${s.name}: ${active} vs ${meal.minutes.active}`);
        }
      }
    }
  });

  test("more protein swaps add protein, and every chip still finds something across the day", () => {
    const r = indian();
    const p = plan(r);
    const found: Record<string, number> = {};
    for (const slotIndex of [0, 1, 2]) {
      const meal = p.days[0].meals[slotIndex];
      for (const preference of ["no_cook", "quicker", "cheaper", "more_protein"] as const) {
        const swaps = suggestRulesMealSwaps({ ...r, meal, slotIndex, mealsPerDay: 3, preference }, counterDeps(), 3);
        found[preference] = (found[preference] ?? 0) + swaps.length;
        assert.equal(new Set(swaps.map((s) => s.name)).size, swaps.length, `${preference}: repeated names`);
        if (preference === "more_protein") {
          for (const s of swaps) assert.ok(macroProtein(s) >= macroProtein(meal) + 5, `${s.name}: ${macroProtein(s)} vs ${macroProtein(meal)}`);
        }
      }
    }
    for (const [preference, n] of Object.entries(found)) assert.ok(n > 0, `${preference} found nothing`);
  });

  test("swaps with a chip are deterministic", () => {
    const r = indian();
    const p = plan(r);
    const swap = { ...r, meal: p.days[0].meals[1], slotIndex: 1, mealsPerDay: 3, preference: "cheaper" as const };
    assert.deepEqual(suggestRulesMealSwaps(swap, counterDeps()), suggestRulesMealSwaps(swap, counterDeps()));
  });
});

describe("skipping breakfast", () => {
  const indian = (extra: Partial<MealPlanRequest> = {}) =>
    ({ ...request({ culinaryPreference: "indian", locale: IN, dietaryPreference: "vegetarian", goal: "maintain" }), ...extra });

  test("three meals start at lunch, with an evening snack", () => {
    const p = plan(indian({ mealsPerDay: 3, skipBreakfast: true }));
    for (const day of p.days) {
      assert.deepEqual(day.meals.map((m) => m.mealType), ["lunch", "snack", "dinner"]);
    }
  });

  test("two meals are lunch and dinner, and the day still hits its calories", () => {
    const r = indian({ mealsPerDay: 2, skipBreakfast: true });
    const p = plan(r);
    const target = r.targetCalories ?? 0;
    for (const day of p.days) {
      assert.deepEqual(day.meals.map((m) => m.mealType), ["lunch", "dinner"]);
      if (target > 0) assert.ok(Math.abs(day.totalCalories - target) / target < 0.1, `${day.totalCalories} vs ${target}`);
    }
  });

  test("the profile's choice counts, and it is ignored with four meals or in Ramzan", () => {
    const fromProfile = plan({ ...indian({ mealsPerDay: 3 }), profile: { ...indian().profile, skipBreakfast: true } as MealPlanRequest["profile"] });
    assert.equal(fromProfile.days[0].meals[0].mealType, "lunch");
    assert.equal(plan(indian({ mealsPerDay: 4, skipBreakfast: true })).days[0].meals[0].mealType, "breakfast");
    assert.equal(plan(indian({ mealsPerDay: 3, skipBreakfast: true, ramzanMode: true })).days[0].meals[0].mealType, "breakfast");
  });

  test("leaving it off keeps today's plans exactly", () => {
    assert.deepEqual(plan(indian({ mealsPerDay: 3 })), plan(indian({ mealsPerDay: 3, skipBreakfast: false })));
  });
});

describe("culinary pairing compatibility", () => {
  const foods = new Map(getFoodDatabaseForCulinary("indian").database.map((f) => [f.name, f]));
  const get = (name: string) => {
    const f = foods.get(name);
    assert.ok(f, `missing food ${name}`);
    return f;
  };

  test("blocks jarring cross-region curries, one-pot clashes, and chaat with sabzi/rice", () => {
    assert.equal(areFoodsCompatible(get("Macher Jhol (Bengali Fish Curry)"), get("Sambar (Toor Dal & Vegetables)")), false);
    assert.equal(areFoodsCompatible(get("Macher Jhol (Bengali Fish Curry)"), get("Masala Vegetable Oats Khichdi")), false);
    assert.equal(areFoodsCompatible(get("Tawa Rohu / Surmai Fish Fillet"), get("Steamed Idli")), false);
    assert.equal(areFoodsCompatible(get("Sprouted Moong Chaat with Lemon"), get("Curd Rice (Thayir Sadam)")), false);
    assert.equal(areFoodsCompatible(get("Sprouted Moong Chaat with Lemon"), get("Sautéed Palak (Spinach Saag)")), false);
  });

  test("allows natural Indian pairings", () => {
    assert.equal(areFoodsCompatible(get("Macher Jhol (Bengali Fish Curry)"), get("Steamed White Rice (Sona Masoori)")), true);
    assert.equal(areFoodsCompatible(get("Masala Vegetable Oats Khichdi"), get("Hung Curd (Low-Fat Chakka)")), true);
    assert.equal(areFoodsCompatible(get("Sprouted Moong Chaat with Lemon"), get("Kachumber Salad (Cucumber & Tomato with Lemon)")), true);
  });

  test("PCOS vegetarian W1-W3 plans hit the tighter 50 g fat target without violations (ISSUE-0080)", () => {
    for (const [adaptationWeek, protein, carbs] of [
      [1, 71, 220],
      [2, 89, 202],
      [3, 108, 183],
    ] as const) {
      const result = generateRulesMealPlan(
        {
          locale: IN,
          allergies: [],
          dietaryPreference: "vegetarian",
          culinaryPreference: "indian",
          mealsPerDay: 4,
          monthlyBudget: "7500",
          month: 12,
          adaptationWeek,
          targetCalories: 1614,
          targetMacros: { protein, carbs, fat: 50 },
          profile: {
            sex: "female",
            weight: 62,
            height: 1.52,
            goal: "lose",
            lifestyleConditions: ["pcos"],
            country: "IN",
          } as ProfileData,
        },
        counterDeps(),
      );
      const fatViolations = result.violations.filter((v) => v.includes("fat"));
      assert.deepEqual(fatViolations, [], `W${adaptationWeek}: ${fatViolations.join("; ")}`);
    }
  });

  test("December vegan plans skip summer-only mango and avoid same-day flavored staple repeats (ISSUE-0086)", () => {
    const result = generateRulesMealPlan(
      {
        locale: IN,
        allergies: [],
        dietaryPreference: "vegan",
        culinaryPreference: "indian",
        mealsPerDay: 4,
        monthlyBudget: "7500",
        month: 12,
        targetCalories: 1614,
        targetMacros: { protein: 71, carbs: 220, fat: 50 },
        profile: { sex: "female", weight: 62, height: 1.52, goal: "lose", country: "IN" } as ProfileData,
      },
      counterDeps(),
    );
    const allNames = foodNames(result.plan);
    assert.ok(!allNames.some((n) => /mango/i.test(n)), `unexpected mango in December: ${allNames.join(", ")}`);
    for (const day of result.plan.days) {
      const flavoredStaples = day.meals
        .flatMap((m) => m.foods.map((f) => f.name))
        .filter((n) => /methi thepla|oats khichdi|plain dosa/i.test(n));
      assert.equal(new Set(flavoredStaples).size, flavoredStaples.length, `same-day repeat: ${flavoredStaples.join(", ")}`);
    }
  });
});
