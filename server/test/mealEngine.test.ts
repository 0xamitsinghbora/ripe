import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import type { MealPlanRequest, MealSwapRequest } from "../../shared/api";
import type { ProfileData } from "../../shared/domain";
import type { DietaryPreference, DietPlan } from "../../shared/plans";
import { CUISINES, type MealType } from "../src/plans/engine/mealArchetypes";
import {
  aminoAcidScore,
  FOOD_SODIUM_MAX_MG,
  MIN_COOKING_SALT_G,
  nutrientsOf,
  PLAN_NUTRIENT_KEYS,
} from "../../shared/plans/nutrients";
import {
  fiberBand,
  generateRulesMealPlan,
  isAvoided,
  isDairyFood,
  isMeatFood,
  kcalPer100,
  MEAL_ENGINE_VERSION,
  normalizeMealRequest,
  nutrientTargetsFor,
  planMealDay,
  probioticPossible,
  solvePortions,
  tasteOf,
  suggestRulesMealSwaps,
  type SolverFood,
} from "../src/plans/engine/mealEngine";
import { mulberry32, pickTopK } from "../src/plans/engine/random";
import { getFoodDatabaseForCulinary, isFoodAllowed, type FoodTemplate } from "../src/plans/regionalDatabases";
import { mealMatrix } from "./planMatrix";

const UPDATE = process.env.UPDATE_GOLDEN === "1";
const GOLDEN_DIR = join(import.meta.dirname, "golden");

const US = { countryCode: "US", currencySymbol: "$", isIndianRegion: false };
const IN = { countryCode: "IN", currencySymbol: "₹", isIndianRegion: true };

function counterDeps(prefix = "id") {
  let n = 0;
  return { newId: () => `${prefix}-${++n}`, now: () => 1_700_000_000_000 };
}

type Case = Partial<Omit<MealPlanRequest, "profile">> & { goal?: "lose" | "maintain" | "gain" };

function request({ goal = "maintain", ...rest }: Case = {}): MealPlanRequest {
  return {
    locale: US,
    dietaryPreference: "none",
    culinaryPreference: "global",
    allergies: [],
    monthlyBudget: "moderate",
    mealsPerDay: 3,
    targetCalories: 2200,
    profile: { goal } as ProfileData,
    ...rest,
  };
}

const plan = (r: MealPlanRequest, deps = counterDeps()) => generateRulesMealPlan(r, deps).plan;

/** The plan without ids and timestamp: what must depend on the request alone. */
const content = (p: DietPlan) => ({ ...p, id: undefined, createdAt: undefined, meals: p.meals.map((m) => ({ ...m, id: undefined })) });

const foodNames = (p: DietPlan) => p.meals.flatMap((m) => m.foods.map((f) => f.name));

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
    assert.ok(Math.abs(grams[0]! - 50 * 1.03) <= 5, `protein food ${grams[0]}`);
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
      const diet = r.dietaryPreference === "veg" ? "vegetarian" : r.dietaryPreference;
      const label = `${r.culinaryPreference} ${diet} ${r.profile!.goal} ${r.mealsPerDay}m ${r.monthlyBudget} ${r.targetCalories}`;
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

      const key = `${r.culinaryPreference} ${diet} ${r.profile!.goal}`;
      const cell = (cells[key] ??= { misses: 0, of: 0, kinds: [], bestProteinPct: bestProteinPct(r.culinaryPreference!, diet) });
      cell.of++;
      if (violations.length > 0) {
        cell.misses++;
        for (const v of violations) {
          const m = /^(\w+) ([\d.]+) .*target ([\d.]+)/.exec(v) ?? /^(day) is ([\d.]+) kcal, target ([\d.]+)/.exec(v);
          const kind = m ? `${m[1] === "day" ? "kcal" : m[1]} ${Number(m[2]) > Number(m[3]) ? "over" : "under"}` : v;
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
      "global-none-lose-4": request({ goal: "lose", targetCalories: 1800, mealsPerDay: 4 }),
      "global-vegday-of-none": request({ dietaryPreference: "vegetarian", mainDiet: "none" }),
      "mediterranean-pescatarian-gain": request({ culinaryPreference: "mediterranean", dietaryPreference: "pescatarian", goal: "gain", targetCalories: 3000, monthlyBudget: "premium" }),
      "east-asian-vegan-maintain": request({ culinaryPreference: "east_asian", dietaryPreference: "vegan", targetCalories: 2000, monthlyBudget: "budget" }),
      "middle-eastern-halal-lose-4": request({ culinaryPreference: "middle_eastern", dietaryPreference: "halal", goal: "lose", targetCalories: 1600, mealsPerDay: 4 }),
      "latin-american-kosher-maintain": request({ culinaryPreference: "latin_american", dietaryPreference: "kosher", targetCalories: 2400 }),
      "global-gluten-dairy-free": request({ allergies: ["Gluten", "dairy"], targetMacros: { protein: 150, carbs: 220, fat: 70 } }),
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

  test("kosher meals never mix meat and dairy", () => {
    for (const r of mealMatrix().filter((c) => c.dietaryPreference === "kosher")) {
      for (const meal of planMealDay(r).meals) {
        const meat = meal.items.some((it) => isMeatFood(it.food));
        const dairy = meal.items.some((it) => isDairyFood(it.food));
        assert.ok(!(meat && dairy), meal.items.map((it) => it.food.name).join(", "));
      }
    }
  });

  test("an empty category is skipped, never filled from another", () => {
    // The Mediterranean list has no vegan dairy, so no dairy snack and no dairy anywhere.
    const { meals } = planMealDay(request({ culinaryPreference: "mediterranean", dietaryPreference: "vegan", mealsPerDay: 4 }));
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
      assert.ok(tiers[0]! < tiers[2]!, `${cuisine}: ${tiers.map((t) => t.toFixed(2)).join(" / ")}`);
      const [budget, moderate, premium] = (["budget", "moderate", "premium"] as const).map((monthlyBudget) =>
        foodNames(plan(request({ culinaryPreference: cuisine, monthlyBudget, mealsPerDay: 4 }))).join("|")
      );
      assert.ok(moderate !== budget && moderate !== premium, `${cuisine}: moderate matches another tier`);
    }
  });

  test("every food has a short label and the meals it belongs in", () => {
    for (const cuisine of CUISINES) {
      for (const food of getFoodDatabaseForCulinary(cuisine).database as FoodTemplate[]) {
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
      const n = p.nutrition!;
      assert.ok(n.fiberTarget > 0 && n.energyDensity > 0, JSON.stringify(n));
      if (n.fiber >= n.fiberTarget * 0.9) fiberHits++;
      if (n.probiotics.length > 0) probioticDays++;
      for (const meal of p.meals.filter((m) => m.mealType !== "snack")) {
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
      for (const it of items) if (it.role === "veg_side") vegGrams[r.profile!.goal!]!.push(it.grams);
    }
    // Floors well under today's numbers (scripts/planReport.ts), to catch a regression.
    assert.ok(fiberHits / cases.length >= 0.95, `fibre target met on ${fiberHits}/${cases.length} days`);
    assert.ok(probioticDays / cases.length >= 0.8, `probiotic food on ${probioticDays}/${cases.length} days`);
    assert.ok(contrast / mainMeals >= 0.9, `texture contrast in ${contrast}/${mainMeals} meals`);
    // Volume: losing weight gets the biggest plate of vegetables, gaining the smallest.
    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    assert.ok(avg(vegGrams.lose!) > avg(vegGrams.maintain!) && avg(vegGrams.maintain!) > avg(vegGrams.gain!),
      `veg grams ${Object.entries(vegGrams).map(([g, xs]) => `${g} ${avg(xs).toFixed(0)}`).join(", ")}`);
  });

  test("a meal's name only mentions foods in that meal", () => {
    for (const r of mealMatrix().filter((_, i) => i % 5 === 0)) {
      const p = plan(r);
      const { database } = getFoodDatabaseForCulinary(r.culinaryPreference);
      const labelOf = new Map(database.map((f) => [f.name, f.label]));
      for (const meal of p.meals) {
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
        for (const meal of plan(request({ culinaryPreference: cuisine, mealsPerDay: 4, variant })).meals) {
          const set = names.get(meal.mealType!) ?? new Set<string>();
          set.add(meal.name);
          names.set(meal.mealType!, set);
        }
      }
      for (const [type, set] of names) {
        // East Asian snacks have three shapes, and the savory one (edamame with
        // seaweed salad) rarely fits under the sodium limit beside the day's
        // miso or kimchi: two names is what that food list allows.
        const least = cuisine === "east_asian" && type === "snack" ? 2 : 3;
        assert.ok(set.size >= least, `${cuisine} ${type}: ${[...set].join(" | ")}`);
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
      assert.ok(foodNames(veg).every((n) => !/chicken|fish|eggs?|huevos|salmon|tuna|steak|sardines|sea bass|mackerel/i.test(n)), foodNames(veg).join(", "));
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
    assert.deepEqual(labels("paneer"), ["Palak Paneer", "Paneer Bhurji", "Paneer Tikka"]);
    assert.deepEqual(labels("brown rice"), ["Brown Rice"]);
    // Not part of another word: "egg" is not eggplant.
    const mideast = getFoodDatabaseForCulinary("middle_eastern").database;
    assert.ok(!mideast.some((f) => f.label === "Baba Ganoush" && isAvoided(f, ["egg"])));
  });

  test("a disliked food is left out of the plan, its swaps and its vegetarian day", () => {
    for (const goal of ["lose", "maintain", "gain"] as const) {
      for (const avoid of [["paneer"], ["soya", "tofu"], ["rajma", "chole", "oats"]]) {
        const r = indian(avoid, goal);
        const p = plan(r);
        for (const name of foodNames(p)) assert.ok(!avoid.some((a) => name.toLowerCase().includes(a)), `${avoid}: ${name}`);
        const swaps = suggestRulesMealSwaps({ ...r, meal: p.meals[1]!, slotIndex: 1, mealsPerDay: 3 }, counterDeps(), 3);
        for (const name of swaps.flatMap((m) => m.foods.map((f) => f.name))) assert.ok(!avoid.some((a) => name.toLowerCase().includes(a)), `swap ${avoid}: ${name}`);
      }
    }
    const vegDay = plan({ ...indian(["paneer"]), mainDiet: "none" });
    assert.ok(!foodNames(vegDay).some((n) => /paneer/i.test(n)), foodNames(vegDay).join(", "));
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
  const day = plan(request(preferences));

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
        assert.ok(Math.abs(alt.totalCalories - meal.totalCalories) <= meal.totalCalories * 0.05, `${alt.totalCalories} vs ${meal.totalCalories}`);
        assert.equal(alt.mealType, meal.mealType);
        assert.ok(!seen.has(signature(alt.foods)), "repeated alternative");
        seen.add(signature(alt.foods));
        for (const f of alt.foods) assert.ok(isFoodAllowed(byName.get(f.name)!, "vegetarian", ["peanuts"]), f.name);
      }
    });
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
    const n = p.nutrition!;
    assert.ok(n.nutrients && n.nutrientTargets && n.aminoAcidScore);
    const iron = p.meals.flatMap((m) => m.foods).reduce((sum, f) => sum + (nutrientsOf(f.name)!.iron * f.grams) / 100, 0);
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
    const egg = nutrientsOf("Boiled / Poached Eggs")!;
    assert.equal(aminoAcidScore(egg, 13)!.score, 1);
    const rice = aminoAcidScore(nutrientsOf("Steamed White Short-Grain Rice")!, 2.4)!;
    assert.equal(rice.limiting, "lysine");
    assert.ok(rice.score < 1);
  });

  test("a diet with no probiotic food at all is not held to the rule", () => {
    // Jain rules out kanji (a root vegetable), and a dairy allergy every curd.
    const r = request({ culinaryPreference: "indian", locale: IN, dietaryPreference: "jain", allergies: ["lactose", "dairy"] });
    assert.equal(probioticPossible(normalizeMealRequest(r)), false);
    assert.ok(!planMealDay(r).violations.includes("no probiotic food"));
    assert.equal(probioticPossible(normalizeMealRequest(request({ culinaryPreference: "indian", locale: IN, dietaryPreference: "jain" }))), true);
  });

  test("the portion solver keeps fibre inside its band", () => {
    // A high-fibre and a no-fibre carb, same macros: the solver mixes them to land in the band.
    const carb = (fiber: number): SolverFood => ({ perGram: [0.05, 0.5, 0.01, (0.05 * 4 + 0.5 * 4 + 0.01 * 9), fiber], min: 0, max: 600, optional: false });
    const target = { protein: 20, carbs: 200, fat: 4 };
    const { grams } = solvePortions([carb(0.2), carb(0)], [{ members: [0, 1], target, weight: 1, fiber: { min: 20, max: 40 } }], [200, 200]);
    const fiber = grams[0]! * 0.2;
    assert.ok(fiber >= 20 && fiber <= 40, `fibre ${fiber} g`);
  });

  test("the portion solver keeps saturated fat, sodium and calcium under their limits", () => {
    // Paneer-like (salty, rich, calcium) and dal-like protein: the solver leans on the second.
    const paneer: SolverFood = { perGram: [0.2, 0.05, 0.2, 2.6, 0, 0.12, 6, 4], min: 0, max: 400, optional: false };
    const dal: SolverFood = { perGram: [0.09, 0.2, 0.03, 1.4, 0.05, 0.005, 0.1, 0.3], min: 0, max: 600, optional: false };
    const target = { protein: 60, carbs: 100, fat: 30 };
    const limits = { sfa: 15, sodium: 800, calcium: 1000 };
    const { grams } = solvePortions([paneer, dal], [{ members: [0, 1], target, weight: 1, limits }], [250, 100]);
    const total = (k: number) => grams[0]! * paneer.perGram[k]! + grams[1]! * dal.perGram[k]!;
    assert.ok(total(5) <= limits.sfa, `saturated fat ${total(5)} g`);
    assert.ok(total(6) <= limits.sodium, `sodium ${total(6)} mg`);
    assert.ok(total(7) <= limits.calcium, `calcium ${total(7)} mg`);
  });

  test("a plan leaves room for cooking salt, and says how much", () => {
    for (const dietaryPreference of ["vegetarian", "jain", "none"] as const) {
      const p = plan(request({ culinaryPreference: "indian", locale: IN, dietaryPreference }));
      const n = p.nutrition!;
      assert.ok(n.nutrients!.sodium <= FOOD_SODIUM_MAX_MG, `${dietaryPreference}: ${n.nutrients!.sodium} mg`);
      assert.ok(n.saltGrams! >= MIN_COOKING_SALT_G, `${dietaryPreference}: ${n.saltGrams} g salt`);
    }
  });

  test("main meals have more than one taste and texture, and every day a prebiotic food", () => {
    for (const r of mealMatrix().filter((c) => c.culinaryPreference === "indian" && c.monthlyBudget === "moderate")) {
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
