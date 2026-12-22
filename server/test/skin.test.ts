import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { MealPlanRequest } from "../../shared/api";
import type { ProfileData } from "../../shared/domain";
import { coachPrompt, coachSystemPrompt } from "../src/ai/prompts";
import {
  generateRulesMealPlan,
  milkSoftPenaltyFor,
  normalizeMealRequest,
  prefersLowGi,
} from "../src/plans/engine/mealEngine";

function counterDeps() {
  let n = 0;
  return { newId: () => `id-${++n}`, now: () => 1700000000000 };
}

function indian(over: Partial<MealPlanRequest> = {}): MealPlanRequest {
  return {
    locale: { countryCode: "IN", currencySymbol: "₹", isIndianRegion: true },
    dietaryPreference: "none",
    culinaryPreference: "indian",
    allergies: [],
    monthlyBudget: "moderate",
    mealsPerDay: 4,
    targetCalories: 2000,
    targetMacros: { protein: 120, carbs: 245, fat: 60 },
    days: 7,
    ...over,
  };
}

const isRefinedHighGi = (name: string) =>
  /white rice|poha|bread|rusk|namkeen/i.test(name);

function refinedMealShare(plan: ReturnType<typeof generateRulesMealPlan>["plan"]): number {
  let refined = 0;
  let total = 0;
  for (const day of plan.days) {
    for (const meal of day.meals) {
      for (const food of meal.foods) {
        total++;
        if (isRefinedHighGi(food.name)) refined++;
      }
    }
  }
  return total === 0 ? 0 : refined / total;
}

function avgFiber(plan: ReturnType<typeof generateRulesMealPlan>["plan"]): number {
  const days = plan.days.filter((d) => d.nutrition);
  return days.reduce((s, d) => s + (d.nutrition?.fiber ?? 0), 0) / Math.max(1, days.length);
}

describe("skin concerns meal engine", () => {
  test("normalizeMealRequest dedupes and drops unknown skinConcerns, omitting empty", () => {
    const clean = normalizeMealRequest(
      indian({
        profile: {
          sex: "female",
          goal: "maintain",
          skinConcerns: ["acne", "acne", "bogus", "oily"] as unknown as ProfileData["skinConcerns"],
        } as ProfileData,
      }),
    );
    assert.deepEqual(clean.skinConcerns, ["acne", "oily"]);

    const empty = normalizeMealRequest(
      indian({
        profile: {
          sex: "female",
          goal: "maintain",
          skinConcerns: ["bogus"] as unknown as ProfileData["skinConcerns"],
        } as ProfileData,
      }),
    );
    assert.equal("skinConcerns" in empty, false);
  });

  test("prefersLowGi combines lifestyle conditions and skin concerns once", () => {
    assert.equal(prefersLowGi({}), false);
    assert.equal(prefersLowGi({ skinConcerns: ["dry"] }), false);
    assert.equal(prefersLowGi({ skinConcerns: ["sensitive"] }), false);
    assert.equal(prefersLowGi({ skinConcerns: ["pigmentation"] }), false);
    assert.equal(prefersLowGi({ skinConcerns: ["acne"] }), true);
    assert.equal(prefersLowGi({ skinConcerns: ["oily"] }), true);
    assert.equal(prefersLowGi({ lifestyleConditions: ["pcos"] }), true);
    assert.equal(prefersLowGi({ lifestyleConditions: ["pcos"], skinConcerns: ["acne"] }), true);
  });

  test("milk soft penalty applies only to liquid milk on non-veg/eggetarian acne plans", () => {
    assert.ok(milkSoftPenaltyFor({ diet: "none", skinConcerns: ["acne"] }, "Toned Milk (Glass)") > 0);
    assert.ok(milkSoftPenaltyFor({ diet: "eggetarian", skinConcerns: ["acne"] }, "Overnight Oats Soaked in Milk") > 0);

    // Off for vegetarian, vegan, and Jain diets.
    assert.equal(milkSoftPenaltyFor({ diet: "vegetarian", skinConcerns: ["acne"] }, "Toned Milk (Glass)"), 0);
    assert.equal(milkSoftPenaltyFor({ diet: "vegan", skinConcerns: ["acne"] }, "Toned Milk (Glass)"), 0);
    assert.equal(milkSoftPenaltyFor({ diet: "jain", skinConcerns: ["acne"] }, "Toned Milk (Glass)"), 0);

    // Never penalizes paneer, curd, dahi, cheese, or buttermilk.
    assert.equal(milkSoftPenaltyFor({ diet: "none", skinConcerns: ["acne"] }, "Skimmed-Milk Paneer Tikka (Grilled)"), 0);
    assert.equal(milkSoftPenaltyFor({ diet: "none", skinConcerns: ["acne"] }, "Fresh Homemade Dahi (Curd)"), 0);
    assert.equal(milkSoftPenaltyFor({ diet: "none", skinConcerns: ["acne"] }, "Palak Paneer (Spinach Cottage Cheese)"), 0);
    assert.equal(milkSoftPenaltyFor({ diet: "none", skinConcerns: ["acne"] }, "Spiced Chaas (Mint-Jeera Buttermilk)"), 0);

    // Off when acne is not chosen.
    assert.equal(milkSoftPenaltyFor({ diet: "none", skinConcerns: ["oily", "dry"] }, "Toned Milk (Glass)"), 0);
  });

  test("acne plan hits the same kcal and protein targets with fewer refined carbs or more fibre", () => {
    const baseline = generateRulesMealPlan(
      indian({ profile: { sex: "female", goal: "maintain" } as ProfileData }),
      counterDeps(),
    );
    const acne = generateRulesMealPlan(
      indian({ profile: { sex: "female", goal: "maintain", skinConcerns: ["acne"] } as ProfileData }),
      counterDeps(),
    );
    assert.deepEqual(baseline.violations, []);
    assert.deepEqual(acne.violations, []);
    assert.equal(acne.plan.targetMacros?.protein, baseline.plan.targetMacros?.protein);
    assert.equal(acne.plan.targetMacros?.carbs, baseline.plan.targetMacros?.carbs);
    assert.equal(acne.plan.targetMacros?.fat, baseline.plan.targetMacros?.fat);
    const baseRefined = refinedMealShare(baseline.plan);
    const acneRefined = refinedMealShare(acne.plan);
    const baseFiber = avgFiber(baseline.plan);
    const acneFiber = avgFiber(acne.plan);
    assert.ok(
      acneRefined <= baseRefined && acneFiber >= baseFiber,
      `expected lower/equal refined (${acneRefined} vs ${baseRefined}) AND higher/equal fiber (${acneFiber} vs ${baseFiber})`,
    );
  });

  test("vegetarian acne plan builds cleanly and preserves dairy protein sources", () => {
    const vegAcne = generateRulesMealPlan(
      indian({
        dietaryPreference: "vegetarian",
        profile: { sex: "female", goal: "maintain", skinConcerns: ["acne"] } as ProfileData,
      }),
      counterDeps(),
    );
    assert.deepEqual(vegAcne.violations, []);
    assert.ok(vegAcne.plan.days.length === 7);
    const vegBaseline = generateRulesMealPlan(
      indian({
        dietaryPreference: "vegetarian",
        profile: { sex: "female", goal: "maintain" } as ProfileData,
      }),
      counterDeps(),
    );
    const dairyCount = (plan: ReturnType<typeof generateRulesMealPlan>["plan"]) =>
      plan.days
        .flatMap((d) => d.meals.flatMap((m) => m.foods))
        .filter((f) => /milk|paneer|dahi|curd/i.test(f.name)).length;
    assert.ok(dairyCount(vegAcne.plan) > 0, "Expected vegetarian acne plan to keep dairy");
    assert.ok(dairyCount(vegBaseline.plan) > 0);
  });
});

describe("skin coach prompt guardrails", () => {
  test("system prompt forbids diagnosis, prescription names, stopping meds, and brand ratings", () => {
    const sys = coachSystemPrompt();
    assert.match(sys, /Never diagnose a skin condition/i);
    assert.match(sys, /isotretinoin/i);
    assert.match(sys, /tretinoin/i);
    assert.match(sys, /oral antibiotics/i);
    assert.match(sys, /spironolactone/i);
    assert.match(sys, /Never suggest stopping/i);
    assert.match(sys, /branded/i);
    assert.match(sys, /dermatologist/i);
    assert.match(sys, /3 months/i);
  });

  test("user prompt adds PCOS gentle mention only for female + acne without PCOS listed", () => {
    const femaleAcne = coachPrompt({
      question: "What should I eat for breakouts?",
      history: [],
      persona: { name: "Ananya", title: "coach" },
      context: {
        now: { time: "10:00", weekday: "Monday" },
        profile: { sex: "female", skinConcerns: ["acne"], conditions: [] },
        today: { logged: [] },
      },
    });
    assert.match(femaleAcne, /irregular periods/i);
    assert.match(femaleAcne, /never as a diagnosis/i);

    const femaleWithPcos = coachPrompt({
      question: "What should I eat for breakouts?",
      history: [],
      persona: { name: "Ananya", title: "coach" },
      context: {
        now: { time: "10:00", weekday: "Monday" },
        profile: { sex: "female", skinConcerns: ["acne"], conditions: ["pcos"] },
        today: { logged: [] },
      },
    });
    assert.doesNotMatch(femaleWithPcos, /irregular periods/i);

    const maleAcne = coachPrompt({
      question: "What should I eat for breakouts?",
      history: [],
      persona: { name: "Arjun", title: "coach" },
      context: {
        now: { time: "10:00", weekday: "Monday" },
        profile: { sex: "male", skinConcerns: ["acne"], conditions: [] },
        today: { logged: [] },
      },
    });
    assert.doesNotMatch(maleAcne, /irregular periods/i);
  });
});
