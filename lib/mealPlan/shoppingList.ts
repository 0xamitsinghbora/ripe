import { addDays, startOfDay } from "date-fns";
import type { DietPlan, DietPlanMealFood, FoodAisle } from "@/shared/plans";
import { planDayFor } from "./planDay";

/**
 * A week of groceries for the active plan: every food summed over the next
 * seven days (meat and vegetarian days each counted for the days they fall
 * on), grouped by aisle. Ticks are kept in shoppingChecked.ts.
 */

export const SHOPPING_DAYS = 7;

export const AISLE_ORDER: FoodAisle[] = ["veg", "fruit", "protein", "dairy", "grain", "fat", "other"];

export type ShoppingItem = {
  /** Lowercased name; the key ticks are stored under. */
  key: string;
  name: string;
  grams: number;
  aisle: FoodAisle;
};

export type ShoppingSection = { aisle: FoodAisle; items: ShoppingItem[] };

export function buildShoppingList(plan: DietPlan, from = new Date(), days = SHOPPING_DAYS): ShoppingSection[] {
  const totals = new Map<string, ShoppingItem>();
  const start = startOfDay(from);

  for (let i = 0; i < days; i++) {
    for (const meal of planDayFor(plan, addDays(start, i)).meals) {
      for (const food of meal.foods) {
        if (food.grams <= 0) continue;
        const key = food.name.trim().toLowerCase();
        const current = totals.get(key);
        if (current) current.grams += food.grams;
        else totals.set(key, { key, name: food.name.trim(), grams: food.grams, aisle: aisleOf(food) });
      }
    }
  }

  return AISLE_ORDER.flatMap((aisle) => {
    const items = [...totals.values()]
      .filter((item) => item.aisle === aisle)
      .sort((a, b) => b.grams - a.grams);
    return items.length > 0 ? [{ aisle, items }] : [];
  });
}

/**
 * Keyword guesses for plans made before foods carried an aisle, and for model
 * plans that left it out. Main foods come first: "poha with peanuts" is a grain.
 */
const AISLE_WORDS: [FoodAisle, RegExp][] = [
  ["protein", /\b(chicken|fish|egg|eggs|mutton|lamb|beef|pork|turkey|tuna|salmon|prawns?|shrimp|tofu|tempeh|soya|soy|dal|lentils?|chana|chickpeas?|rajma|beans|moong|edamame|seitan|whey)\b/i],
  ["dairy", /\b(milk|curd|dahi|yogh?urt|paneer|cheese|lassi|chaas|buttermilk|kefir|skyr|feta|labneh)\b/i],
  ["grain", /\b(rice|roti|chapati|phulka|bread|oats|poha|upma|quinoa|pasta|noodles|soba|tortilla|pita|millet|jowar|bajra|ragi|idli|dosa|paratha|couscous|bulgur|cereal|muesli)\b/i],
  ["fruit", /\b(apple|banana|guava|orange|mango|papaya|berries|berry|grapes|pear|pomegranate|anar|melon|kiwi|dates|fruit)\b/i],
  ["veg", /\b(salad|sabzi|spinach|palak|vegetables?|veggies|broccoli|carrot|cucumber|tomato|onion|cabbage|gobhi|bhindi|lauki|peppers?|greens|kimchi|bok choy|mushrooms?|beetroot|kachumber)\b/i],
  ["fat", /\b(oil|ghee|butter|nuts?|almonds?|walnuts?|cashews?|peanuts?|seeds?|avocado|tahini|olive)\b/i],
];

export function aisleOf(food: Pick<DietPlanMealFood, "name" | "aisle">): FoodAisle {
  if (food.aisle) return food.aisle;
  return AISLE_WORDS.find(([, words]) => words.test(food.name))?.[0] ?? "other";
}

/** "750 g", "1.4 kg". */
export function formatGrams(grams: number): string {
  if (grams >= 1000) return `${(Math.round(grams / 100) / 10).toLocaleString()} kg`;
  return `${Math.round(grams / 10) * 10 || Math.round(grams)} g`;
}
