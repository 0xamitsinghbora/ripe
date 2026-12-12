import assert from "node:assert/strict";
import { test } from "node:test";
import type { TranslateFn } from "@/lib/i18n/engine";
import { canUseAiBatchPrep, extractWeeklyCookedMeals } from "@/lib/mealPlan/batchPrep";
import { formatCookHouseholdUnit, formatCookModeCard } from "@/lib/mealPlan/cookModeCard";
import type { DietPlan } from "@/shared/plans";

const mockT: TranslateFn = ((key: string, params?: Record<string, string | number | undefined>) => {
  switch (key) {
    case "cookMode.header":
      return `${params?.slot} · ${params?.meal}`;
    case "cookMode.itemsHeading":
      return "मात्रा और सामग्री";
    case "cookMode.oilNote":
      return "तड़के के लिए अधिकतम 1–2 छोटे चम्मच तेल इस्तेमाल करें।";
    case "cookMode.unit.tsp":
      return `${params?.amount} छोटा चम्मच`;
    case "cookMode.unit.tbsp":
      return `${params?.amount} बड़ा चम्मच`;
    case "cookMode.unit.katori":
      return `${params?.amount} कटोरी`;
    case "cookMode.unit.glass":
      return `${params?.amount} गिलास`;
    case "foodUnits.piece":
      return `${params?.count} पीस`;
    case "foodUnits.slice":
      return `${params?.count} स्लाइस`;
    case "recipe.times":
      return `तैयारी ${params?.prep} मि · पकाना ${params?.cook} मि`;
    case "recipe.steps":
      return "विधि";
    case "dietPlan.leftover":
      return "बचा हुआ";
    default:
      return key;
  }
}) as TranslateFn;

void test("formatCookHouseholdUnit formats oil spoons, dal katoris, and counted rotis (ISS-085)", () => {
  assert.equal(formatCookHouseholdUnit("cooking oil", 15, mockT), "1 बड़ा चम्मच");
  assert.equal(formatCookHouseholdUnit("ghee", 5, mockT), "1 छोटा चम्मच");
  assert.equal(formatCookHouseholdUnit("Toor Dal", 150, mockT), "1 कटोरी (150 g)");
  assert.equal(formatCookHouseholdUnit("Whole wheat roti", 80, mockT), "2 पीस");
});

void test("formatCookModeCard creates a localized WhatsApp cook brief offline and with AI recipe (ISS-085)", () => {
  const offlineCard = formatCookModeCard({
    meal: {
      name: "पनीर व रोटी",
      foods: [
        { name: "Paneer", grams: 150 },
        { name: "Roti", grams: 80 },
      ],
    },
    slotLabel: "दोपहर का भोजन",
    language: "hi",
    t: mockT,
    translateFood: (n) => (n === "Paneer" ? "पनीर" : "रोटी"),
  });
  assert.match(offlineCard, /\*दोपहर का भोजन · पनीर व रोटी\*/);
  assert.match(offlineCard, /मात्रा और सामग्री/);
  assert.match(offlineCard, /• पनीर — 150 g/);
  assert.match(offlineCard, /• रोटी — 2 पीस/);
  assert.match(offlineCard, /अधिकतम 1–2 छोटे चम्मच तेल/);

  const aiCard = formatCookModeCard({
    meal: { name: "Dal Tadka", foods: [{ name: "Dal", grams: 150 }] },
    slotLabel: "दोपहर का भोजन",
    recipe: {
      prepMinutes: 10,
      cookMinutes: 20,
      ingredients: [
        { name: "तूर दाल", amount: "60 ग्राम" },
        { name: "घी", amount: "1 छोटा चम्मच" },
      ],
      steps: ["दाल को 3 सीटी आने तक पकाएं।", "हल्का जीरा तड़का लगाएं।"],
      tips: ["ताज़ा धनिया डालें।"],
    },
    t: mockT,
  });
  assert.match(aiCard, /तैयारी 10 मि · पकाना 20 मि/);
  assert.match(aiCard, /1\. दाल को 3 सीटी आने तक पकाएं।/);
  assert.match(aiCard, /💡 ताज़ा धनिया डालें।/);
});

void test("extractWeeklyCookedMeals dedupes home meals & gates Zero-COGS free accounts cleanly (ISS-085)", () => {
  assert.equal(canUseAiBatchPrep(null), false);
  assert.equal(canUseAiBatchPrep({ isPro: false, freeForAll: false, expiresAt: null, periodType: null, willRenew: false, freePhotosLeft: 0 }), false);
  assert.equal(canUseAiBatchPrep({ isPro: true, freeForAll: false, expiresAt: null, periodType: "normal", willRenew: true, freePhotosLeft: null }), true);
  assert.equal(canUseAiBatchPrep({ isPro: false, freeForAll: true, expiresAt: null, periodType: null, willRenew: false, freePhotosLeft: null }), true);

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
