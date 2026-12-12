/**
 * Which plan foods a kitchen can make. The plan engine leaves out a food the
 * user's appliances can't cook (no stove: no dal tadka or tawa roti), so a
 * plan never asks for what can't be made. Recipes adapt on top of this
 * (`mealRecipePrompt`).
 *
 * Every food has ways to make it: each way is a set of appliances that are
 * all needed. A food with no way listed needs no cooking (fruit, curd, nuts,
 * oils, salads). A kitchen with a stove or induction can cook everything in
 * the plan databases, so only a kitchen without one is ever restricted.
 */
import type { KitchenAppliance } from "../domain";
import type { FoodTemplate } from "./regionalDatabases";

type Way = readonly KitchenAppliance[];

const HOB: Way[] = [["gas_stove"], ["induction"]];
const HOB_OR_GRILL: Way[] = [...HOB, ["oven"], ["air_fryer"]];
const HOB_OR_STEAM: Way[] = [...HOB, ["microwave"], ["rice_cooker"]];
const HOB_OR_ELECTRIC_POT: Way[] = [...HOB, ["rice_cooker"]];
const HOT_DRINK: Way[] = [...HOB, ["kettle"], ["microwave"]];
const HOB_OR_MICROWAVE: Way[] = [...HOB, ["microwave"]];

/**
 * Name patterns, checked in order; the first match decides. Written for the
 * Indian database first (India-first), with generic words that also cover the
 * other cuisines' foods. Anything else (curries, sabzis, stir-fries) needs a stove.
 */
const RULES: { pattern: RegExp; ways: Way[] }[] = [
  { pattern: /\b(chai|tea|coffee)\b/i, ways: HOT_DRINK },
  // Grilled, baked or tikka: a tawa, an oven or an air fryer.
  { pattern: /\b(tikka|grilled|baked|tandoori|pan-seared|fillet|kebab|seared)\b/i, ways: HOB_OR_GRILL },
  // Cooked dishes whose names also hold a ready-to-eat word ("raw banana", "cottage cheese").
  { pattern: /\b(poriyal|palak|saag)\b/i, ways: HOB },
  { pattern: /\b(bhurji|scrambled)\b/i, ways: HOB_OR_MICROWAVE },
  // Cooked dishes named after a ready-to-eat part: curd rice is cooked rice,
  // and usal or misal is a curry of sprouts. Without these, a kettle-only
  // kitchen was served both (ISS-028).
  { pattern: /\b(curd rice|thayir sadam|dahi chawal)\b/i, ways: HOB_OR_STEAM },
  { pattern: /\b(usal|misal)\b/i, ways: HOB_OR_ELECTRIC_POT },
  // Soaked in water just off the boil (soya chunks): a kettle will do.
  { pattern: /\bkettle\b/i, ways: HOT_DRINK },
  // Ready to eat: bought roasted, raw, fermented or fresh.
  {
    pattern:
      /\b(fresh|raw|salad|kachumber|sprouted|dahi|curd|yogurt|yoghurt|chakka|chaas|buttermilk|kanji|kimchi|ghee|oil|nuts?|seeds?|makhana|bhuna chana|moongphali|sattu|soaked|overnight|almonds?|walnuts?|hummus|cheese|bread|tortillas?|pita|olives?|fruit|banana|papaya|guava|apple|pomegranate|berries|orange|mango|avocado|milk)\b/i,
    ways: [],
  },
  { pattern: /\broasted\b/i, ways: HOB_OR_GRILL },
  // Tawa breads and chillas, before "dal" ("moong dal chilla").
  { pattern: /\b(roti|phulka|paratha|chilla|dosa|uttapam)\b/i, ways: HOB },
  { pattern: /\b(rice|khichdi|steamed|idli)\b/i, ways: HOB_OR_STEAM },
  { pattern: /\b(boiled|eggs?)\b/i, ways: HOB_OR_STEAM },
  { pattern: /\bsabzi\b/i, ways: HOB },
  { pattern: /\b(dal|rajma|chole|chana|lentils?|beans|soup|stew)\b/i, ways: HOB_OR_ELECTRIC_POT },
  { pattern: /\b(oats|porridge|poha|upma|lauki|tori)\b/i, ways: HOB_OR_MICROWAVE },
];

/** The ways to make a food; empty when it needs no cooking. Unknown foods are treated as needing a stove. */
export function cookingWays(food: Pick<FoodTemplate, "name" | "category">): Way[] {
  for (const rule of RULES) if (rule.pattern.test(food.name)) return rule.ways;
  // Fruit and fats need nothing; anything else unknown, a stove.
  if (food.category === "fruit" || food.category === "fat") return [];
  return HOB;
}

/** True when the kitchen has everything one of the food's ways needs. */
export function canCook(food: Pick<FoodTemplate, "name" | "category">, appliances: readonly KitchenAppliance[]): boolean {
  const ways = cookingWays(food);
  if (ways.length === 0) return true;
  const have = new Set(appliances);
  return ways.some((way) => way.every((appliance) => have.has(appliance)));
}

/** Whether a kitchen restricts the plan at all: only one without a stove or induction does. */
export function kitchenRestricts(appliances: readonly KitchenAppliance[] | undefined): appliances is readonly KitchenAppliance[] {
  return Array.isArray(appliances) && appliances.length > 0 && !appliances.includes("gas_stove") && !appliances.includes("induction");
}
