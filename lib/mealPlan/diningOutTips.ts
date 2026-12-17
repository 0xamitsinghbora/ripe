import type { DietaryPreference, DietPlanMeal } from "@/shared/plans";

export type DiningOutGuidance = {
  proteinTips: string[];
  orderingTips: string[];
};

/**
 * Ordering and protein-boosting tips shown instead of a cooking recipe when
 * Travel mode is set to Hotels / dining out.
 */
export function diningOutTips(options: {
  meal: Pick<DietPlanMeal, "mealType" | "foods">;
  diet?: DietaryPreference;
}): DiningOutGuidance {
  const { meal, diet } = options;
  const isBreakfast = meal.mealType === "breakfast";
  const isSnack = meal.mealType === "snack";

  let proteinTips: string[];
  if (isSnack) {
    if (diet === "vegan") {
      proteinTips = [
        "Pick roasted chana, roasted peanuts, or a handful of almonds instead of biscuits or fried snacks.",
        "Keep a plant protein sachet in your bag so you can mix a shake with water anytime.",
      ];
    } else if (diet === "vegetarian" || diet === "jain") {
      proteinTips = [
        "Choose roasted chana, roasted peanuts, plain curd, or salted chaas over biscuits or pastries.",
        "If your day is short on protein, keep a whey protein sachet handy for your hotel room.",
      ];
    } else {
      proteinTips = [
        "Grab 2 boiled eggs, roasted chana, peanuts, or plain curd instead of bakery snacks.",
        "Keep a whey protein sachet handy to top up protein when hotel snacks are carb-heavy.",
      ];
    }
  } else if (diet === "vegan") {
    proteinTips = [
      "Ask for double dal, chole, rajma, or grilled tofu if available on the menu.",
      "Pair your meal with roasted chana or peanuts, or keep a plant protein sachet for your room.",
    ];
  } else if (diet === "vegetarian" || diet === "jain") {
    proteinTips = [
      "Ask for grilled paneer tikka, paneer bhurji, or double dal/rajma/chole to raise protein without heavy gravy.",
      "Order a bowl of plain curd (dahi) or unsweetened chaas alongside your meal.",
      "Keep roasted chana, roasted peanuts, or a protein sachet in your room if hotel portions are small.",
    ];
  } else if (diet === "eggetarian") {
    proteinTips = [
      isBreakfast
        ? "Add 2–3 boiled eggs or an egg-white omelette/bhurji from the hotel breakfast counter."
        : "Add 2–3 boiled eggs, an egg-white bhurji, or grilled paneer tikka on the side.",
      "Order plain curd (dahi) or double dal with your meal, and keep roasted chana or a protein sachet handy.",
    ];
  } else {
    proteinTips = [
      isBreakfast
        ? "Add 2–3 boiled eggs or an egg-white omelette from the breakfast counter."
        : "Add an extra side of tandoori/grilled chicken tikka, grilled fish, or 2 boiled eggs.",
      "Pair your meal with plain curd (dahi) or double dal, and keep a protein sachet handy if needed.",
    ];
  }

  const orderingTips = isSnack
    ? [
        "Order unsweetened masala chai, filter coffee, or plain chaas instead of sweet lassi, juices, or sodas.",
        "Ask for fresh cut fruit or plain nuts instead of fried hotel snacks.",
      ]
    : [
        "Choose tandoori roti, phulka, or steamed rice instead of butter naan, kulcha, or fried rice.",
        "Ask for less oil, butter, or ghee—pick dry tandoori/grilled dishes over rich creamy gravies.",
        "Start with a plain kachumber or green salad (lemon only, no mayo dressings) to stay fuller.",
        "Pick water, plain chaas, or unsweetened chai/coffee instead of sweet lassi or sugary drinks.",
      ];

  return { proteinTips, orderingTips };
}
