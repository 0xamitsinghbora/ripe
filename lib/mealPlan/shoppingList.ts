import { addDays, startOfDay } from "date-fns";
import type { HouseholdSettings, PantryStaple, ProfileData } from "@/shared/domain";
import type { DietPlan, DietPlanMealFood, FoodAisle } from "@/shared/plans";
import { FOOD_GROCERIES, type FoodGrocery } from "@/shared/plans/foodGroceries";
import { householdScale, isSharedPotFood, sharedBaseDiet } from "@/shared/plans/household";
import { isPantryGrocery } from "@/shared/plans/pantry";
import { findPlanFoodByName } from "@/shared/plans/regionalDatabases";
import { planDayFor } from "./planDay";

/**
 * A week of groceries for the active plan: every dish broken into what to buy
 * (dal, rice, atta, curd, onions, oil) at raw weight, summed over the next
 * seven days (meat and vegetarian days each counted for the days they fall
 * on), grouped by aisle (ISS-037). A dish with no grocery breakdown (a model
 * plan's own dish) is listed by its name. Ticks are kept in shoppingChecked.ts.
 */

export const SHOPPING_DAYS = 7;

export const AISLE_ORDER: FoodAisle[] = ["veg", "fruit", "protein", "dairy", "grain", "fat", "other"];

export type ShoppingItem = {
  /** Lowercased name; the key ticks are stored under. */
  key: string;
  name: string;
  grams: number;
  aisle: FoodAisle;
  /** Already in the user's home pantry staples (ISS-073); shown for marking. */
  atHome?: boolean;
};

export type ShoppingSection = { aisle: FoodAisle; items: ShoppingItem[] };

export function buildShoppingList(
  plan: DietPlan,
  from = new Date(),
  days = SHOPPING_DAYS,
  pantryStaples?: readonly PantryStaple[],
  household?: { settings?: HouseholdSettings; userDiet?: ProfileData["dietaryPreference"]; userAllergies?: string[]; userCalories?: number }
): ShoppingSection[] {
  const totals = new Map<string, ShoppingItem>();
  const start = startOfDay(from);
  const partner = household?.settings?.enabled ? household.settings.partner : undefined;
  const sharedDiet = partner ? sharedBaseDiet(household?.userDiet ?? plan.dietaryPreference, partner.dietaryPreference) : undefined;
  const sharedAllergies = partner
    ? [...new Set([...(household?.userAllergies ?? plan.allergies ?? []), ...(partner.allergies ?? [])])].filter((a) => a !== "none")
    : [];
  const scale = partner ? householdScale(household?.userCalories ?? 1800, partner.targetCalories).total : 1;

  for (let i = 0; i < days; i++) {
    for (const meal of planDayFor(plan, addDays(start, i)).meals) {
      for (const food of meal.foods) {
        if (food.grams <= 0) continue;
        const mult = sharedDiet && !isSharedPotFood(food.name, sharedDiet, sharedAllergies) ? 1 : scale;
        const scaledGrams = food.grams * mult;
        const groceries = groceriesOf(food.name);
        const parts: FoodGrocery[] = groceries
          ? groceries.map(([name, aisle, per100]) => [name, aisle, (per100 * scaledGrams) / 100])
          : [[food.name.trim(), aisleOf(food), scaledGrams]];
        for (const [name, aisle, grams] of parts) {
          const key = name.toLowerCase();
          const current = totals.get(key);
          if (current) current.grams += grams;
          else totals.set(key, { key, name, grams, aisle });
        }
      }
    }
  }

  for (const item of totals.values()) {
    if (isPantryGrocery(item.name, pantryStaples)) item.atHome = true;
  }

  return AISLE_ORDER.flatMap((aisle) => {
    const items = [...totals.values()]
      .filter((item) => item.aisle === aisle)
      .sort((a, b) => b.grams - a.grams);
    return items.length > 0 ? [{ aisle, items }] : [];
  });
}

/** What to buy for 100 g of a plan dish, by its name or the name shown for it. */
function groceriesOf(name: string): FoodGrocery[] | undefined {
  if (Object.hasOwn(FOOD_GROCERIES, name)) return FOOD_GROCERIES[name];
  const template = findPlanFoodByName(name);
  return template && Object.hasOwn(FOOD_GROCERIES, template.name) ? FOOD_GROCERIES[template.name] : undefined;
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
