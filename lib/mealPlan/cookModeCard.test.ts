import assert from "node:assert/strict";
import { test } from "node:test";
import { extractWeeklyCookedMeals } from "@/lib/mealPlan/batchPrep";
import { formatCookHouseholdUnit, formatCookModeCard } from "@/lib/mealPlan/cookModeCard";
import type { DietPlan } from "@/shared/plans";

void test("formatCookHouseholdUnit formats oil spoons, dal katoris, and counted rotis", () => {
  assert.equal(formatCookHouseholdUnit("cooking oil", 15), "1 tbsp");
  assert.equal(formatCookHouseholdUnit("Butter chicken", 280), "280 g");
  assert.equal(formatCookHouseholdUnit("ghee", 5), "1 tsp");
  assert.equal(formatCookHouseholdUnit("Toor Dal", 150), "1 katori (150 g)");
  assert.equal(formatCookHouseholdUnit("Whole wheat roti", 80), "2 pcs");
});

void test("formatCookModeCard creates an English WhatsApp cook brief offline and with AI recipe", () => {
  const offlineCard = formatCookModeCard({
    meal: {
      name: "Paneer & Roti",
      foods: [
        { name: "Paneer", grams: 150 },
        { name: "Roti", grams: 80 },
      ],
    },
    slotLabel: "Lunch",
  });
  assert.match(offlineCard, /\*Lunch · Paneer & Roti\*/);
  assert.match(offlineCard, /Portions & ingredients/);
  assert.match(offlineCard, /• Paneer — 150 g/);
  assert.match(offlineCard, /• Roti — 2 pcs/);
  assert.match(offlineCard, /Keep cooking oil or ghee to 1–2 tsp max/);

  const aiCard = formatCookModeCard({
    meal: { name: "Dal Tadka", foods: [{ name: "Dal", grams: 150 }] },
    slotLabel: "Lunch",
    recipe: {
      prepMinutes: 10,
      cookMinutes: 20,
      ingredients: [
        { name: "Toor dal", amount: "60 g" },
        { name: "Ghee", amount: "1 tsp" },
      ],
      steps: ["Pressure cook the dal for 3 whistles.", "Add a light jeera tadka."],
      tips: ["Garnish with fresh coriander."],
    },
  });
  assert.match(aiCard, /Prep 10 min · Cook 20 min/);
  assert.match(aiCard, /1\. Pressure cook the dal for 3 whistles\./);
  assert.match(aiCard, /💡 Garnish with fresh coriander\./);
});

void test("extractWeeklyCookedMeals dedupes home meals", () => {

  const plan = {
    dietaryPreference: "vegetarian",
    allergies: [],
    days: Array.from({ length: 7 }, (_, i) => ({
      day: i,
      meals: [
        {
          id: `lunch-${i}`,
          name: "Rajma Chawal",
          mealType: "lunch" as const,
          foods: [{ name: "Rajma Curry", grams: 200 }],
          totalCalories: 450,
          cook: i === 0 ? ("mess" as const) : ("self" as const),
        },
        {
          id: `snack-${i}`,
          name: "Curd & Fruit",
          mealType: "snack" as const,
          foods: [{ name: "Curd", grams: 150 }, { name: "Banana", grams: 118 }],
          totalCalories: 200,
        },
      ],
    })),
  } as unknown as DietPlan;

  const extracted = extractWeeklyCookedMeals(plan);
  assert.equal(extracted.length, 1);
  assert.equal(extracted[0].name, "Rajma Chawal");
  assert.equal(extracted[0].days, 6);
});
