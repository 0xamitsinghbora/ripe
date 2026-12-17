import assert from "node:assert/strict";
import { test } from "node:test";
import { buildShoppingList } from "@/lib/mealPlan/shoppingList";
import type { ProfileData, TravelSettings } from "@/shared/domain";
import type { DietPlan, DietPlanMeal } from "@/shared/plans";
import {
  buildHouseholdCookBrief,
  decodeHouseholdInvite,
  encodeHouseholdInvite,
  householdScale,
  sharedBaseDiet,
} from "@/shared/plans/household";
import { activeWorkoutKit, profileForTravel } from "@/shared/plans/travel";
import { generateRulesMealPlan } from "@/shared/planning/mealEngine";

const totals = { totalCalories: 1800, totalMacros: { protein: 100, fat: 50, carbs: 220 } };
const lunchMeal: DietPlanMeal = {
  id: "m1",
  name: "Dal Rice & Chicken",
  mealType: "lunch",
  foods: [
    { name: "Toor / Arhar Dal Fry", grams: 200, macros: { protein: 14, fat: 4, carbs: 38 } },
    { name: "Steamed White Rice (Sona Masoori)", grams: 150, macros: { protein: 4, fat: 0.5, carbs: 42 } },
    { name: "Tawa Grilled Chicken Tikka", grams: 120, macros: { protein: 30, fat: 3, carbs: 0 } },
  ],
  totalCalories: 600,
  totalMacros: { protein: 48, fat: 7.5, carbs: 80 },
};

const plan: DietPlan = {
  id: "p1",
  createdAt: 1,
  days: [{ meals: [lunchMeal], ...totals }],
  notes: "",
};

const homeProfile = {
  goal: "lose",
  workoutEquipment: ["barbell", "machine", "cable", "dumbbell", "bodyweight"],
  workoutSessionMinutes: 75,
  kitchenAppliances: ["gas_stove", "pressure_cooker", "mixer_grinder", "fridge"],
  mealCooks: { dinner: "cook" },
  pantryStaples: ["toor_dal", "mustard_oil", "white_rice"],
  leftovers: true,
} as unknown as ProfileData;

void test("household picks shared vegetarian base and splits cook brief between shared pot and separate meat add-ons", () => {
  assert.equal(sharedBaseDiet("none", "vegetarian"), "vegetarian");
  assert.equal(sharedBaseDiet("vegetarian", "jain"), "jain");
  assert.equal(householdScale(2000, 1500).total, 1.75);

  const brief = buildHouseholdCookBrief([lunchMeal], "none", [], 2000, {
    name: "Priya",
    dietaryPreference: "vegetarian",
    targetCalories: 1500,
  });
  assert.equal(brief.baseDiet, "vegetarian");
  assert.equal(brief.totalScale, 1.75);
  assert.deepEqual(
    brief.meals[0].sharedFoods.map((f) => [f.name, f.combinedGrams]),
    [
      ["Toor / Arhar Dal Fry", 350],
      ["Steamed White Rice (Sona Masoori)", 263],
    ]
  );
  assert.deepEqual(brief.meals[0].separateFoods, [{ name: "Tawa Grilled Chicken Tikka", grams: 120 }]);
});

void test("household shopping list scales shared groceries for two while keeping partner-excluded chicken at 1x", () => {
  const monday = new Date(2026, 11, 7);
  const solo = new Map(buildShoppingList(plan, monday).flatMap((s) => s.items.map((i) => [i.key, i.grams])));
  const couple = new Map(
    buildShoppingList(plan, monday, 7, undefined, {
      settings: {
        enabled: true,
        partner: { name: "Priya", dietaryPreference: "vegetarian", targetCalories: 1500 },
      },
      userDiet: "none",
      userCalories: 2000,
    }).flatMap((s) => s.items.map((i) => [i.key, i.grams]))
  );

  assert.equal(couple.get("chicken breast"), solo.get("chicken breast"));
  assert.ok(Math.abs((couple.get("toor / arhar dal") ?? 0) - (solo.get("toor / arhar dal") ?? 0) * 1.75) < 0.1);
});

void test("household invite code carries kitchen diet only, never weight/safety/cycle data", () => {
  const code = encodeHouseholdInvite(
    { dietaryPreference: "vegetarian", culinaryPreference: "indian", allergies: ["peanuts", "none"] },
    "Priya",
    1600
  );
  assert.ok(!code.includes("weight") && !code.includes("safety") && !code.includes("cycle"));
  assert.deepEqual(decodeHouseholdInvite(code), {
    name: "Priya",
    dietaryPreference: "vegetarian",
    culinaryPreference: "indian",
    allergies: ["peanuts"],
    targetCalories: 1600,
  });
  assert.equal(decodeHouseholdInvite("bad-code"), null);
});

void test("travel mode overrides meal kitchen/cooks temporarily while keeping home profile intact", () => {
  const dining: TravelSettings = {
    active: true,
    foodSetup: "dining_out",
    workoutEquipment: ["bodyweight", "band"],
    workoutSessionMinutes: 30,
  };
  const diningProfile = profileForTravel(homeProfile, dining);
  assert.deepEqual(diningProfile.mealCooks, { breakfast: "mess", lunch: "mess", dinner: "mess" });
  assert.equal(diningProfile.leftovers, false);
  assert.equal(diningProfile.pantryStaples, undefined);
  assert.deepEqual(homeProfile.mealCooks, { dinner: "cook" });
  assert.equal(homeProfile.leftovers, true);

  const kettle: TravelSettings = {
    active: true,
    foodSetup: "kettle_no_stove",
    workoutEquipment: ["dumbbell", "bodyweight"],
    workoutSessionMinutes: 45,
  };
  const kettleProfile = profileForTravel(homeProfile, kettle);
  assert.deepEqual(kettleProfile.kitchenAppliances, ["kettle", "fridge", "microwave"]);
  assert.equal(kettleProfile.mealCooks, undefined);
});

void test("activeWorkoutKit uses travel gear when active and returns home gym kit when inactive", () => {
  const travelling: ProfileData = {
    ...homeProfile,
    travel: {
      active: true,
      foodSetup: "dining_out",
      workoutEquipment: ["bodyweight", "dumbbell"],
      workoutSessionMinutes: 30,
    },
  };
  const during = activeWorkoutKit(travelling);
  assert.equal(during.isTravel, true);
  assert.deepEqual(during.equipment, ["bodyweight", "dumbbell"]);
  assert.equal(during.sessionMinutes, 30);

  const backHome: ProfileData = {
    ...travelling,
    travel: { ...travelling.travel!, active: false },
  };
  const after = activeWorkoutKit(backHome);
  assert.equal(after.isTravel, false);
  assert.deepEqual(after.equipment, homeProfile.workoutEquipment);
  assert.equal(after.sessionMinutes, 75);
});

void test("dining_out travel mode generates full days of meals instead of empty days", () => {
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
        locale: { countryCode: "IN", currencySymbol: "₹", isIndianRegion: true },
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
