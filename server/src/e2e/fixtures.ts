/**
 * Fixed answers for the e2e server (`npm run e2e`), so app flows can assert on
 * exact text. The app's flows (.maestro/audit) refer to these values.
 */

/** The barcode .maestro/audit/50-add-product.yaml opens. */
export const E2E_BARCODE = "8901234500017";

/**
 * An Open Food Facts v2 product body for E2E_BARCODE: a sugary, salty
 * biscuit, so the verdict is not "good" and swaps are asked for.
 */
export const E2E_OFF_PRODUCT = {
  code: E2E_BARCODE,
  product_name: "Cream Biscuits",
  brands: "E2E Foods",
  serving_size: "25 g",
  serving_quantity: 25,
  ingredients_text: "Wheat flour, sugar, palm oil, invert syrup, milk solids, salt",
  nutriments: {
    "energy-kcal_100g": 480,
    proteins_100g: 6,
    carbohydrates_100g: 65,
    sugars_100g: 32,
    fat_100g: 22,
    "saturated-fat_100g": 11,
    fiber_100g: 1.5,
    salt_100g: 1.2,
    sodium_100g: 0.48,
  },
};

/** What the scripted model sees on any plate: one clear food, and one it isn't sure of. */
export const E2E_PHOTO = {
  isFood: true,
  kind: "food",
  name: "Dal, rice and paneer",
  items: [
    { name: "Dal tadka", grams: 200, confidence: 0.9, box: [100, 80, 520, 480] },
    { name: "Cooked rice", grams: 160, confidence: 0.92, box: [420, 300, 900, 800] },
    { name: "Paneer butter masala", grams: 150, confidence: 0.4, box: [120, 520, 480, 940] },
  ],
};

/** What the scripted model says to the coach and product-swap prompts. */
export const E2E_COACH_ANSWER = "Start with two eggs and a bowl of curd: about 25 g of protein.";
export const E2E_PRODUCT_SWAPS = {
  swaps: [
    { name: "Roasted chana", why: "Crunchy like a biscuit, with protein and fibre and little sugar." },
    { name: "Plain makhana", why: "A light, low-sugar snack you can season yourself." },
  ],
};

/** The recipe the scripted model writes for every planned meal. One step has a timer. */
/** Three dishes read off a menu; the boxes are lines of a one-page menu. */
export const E2E_MENU_SCAN = {
  picks: [
    { name: "Grilled Fish with Salad", portion: "1 plate", kcalMin: 380, kcalMax: 460, proteinG: 42, reason: "Most protein here", box: [588, 110, 628, 620] },
    { name: "Paneer Tikka", portion: "6 pieces", kcalMin: 300, kcalMax: 380, proteinG: 22, reason: "Grilled, not fried", box: [204, 110, 244, 470] },
    { name: "Dal Makhani", portion: "1 bowl", kcalMin: 280, kcalMax: 360, proteinG: 14, reason: "Good with one roti", box: [468, 110, 508, 470] },
  ],
  note: "Ask for the butter on the side: it saves about 100 kcal.",
};
export const E2E_RECIPE = {
  prepMinutes: 5,
  cookMinutes: 15,
  ingredients: [
    { name: "Onion", quantity: 1, unit: "medium", food: 1, allergens: [], scalingType: "discrete" },
    { name: "Tomato", quantity: 2, unit: "medium", food: 1, allergens: [], scalingType: "discrete" },
    { name: "Cooking oil", quantity: 1.5, unit: "tsp", food: 1, allergens: [], scalingType: "linear" },
    { name: "Turmeric", quantity: 0.25, unit: "tsp", food: 1, allergens: [], scalingType: "sublinear" },
    { name: "Salt", quantity: null, unit: "to taste", food: 1, allergens: [], scalingType: "sublinear" },
  ],
  steps: [
    "Chop the onion and tomatoes finely.",
    "Heat the oil and cook the onion on medium for 3 minutes, until soft.",
    "Add the tomatoes, turmeric and salt. Cook until the oil separates.",
    "Add the rest, mix well and serve hot.",
  ],
  tips: ["Keep the flame medium, so the onion turns golden without burning."],
};

/** The craving and recipe-import reply: 1 serving, with the usual plate for "the real thing". */
export const E2E_CRAVING = {
  name: "Lighter butter chicken",
  usualCalories: 990,
  usualServing: "a restaurant plate",
  prepMinutes: 10,
  cookMinutes: 20,
  ingredients: [
    { name: "Chicken breast", quantity: 150, unit: "g", gramsEstimate: 150, allergens: [], scalingType: "linear" },
    { name: "Curd", quantity: 100, unit: "g", gramsEstimate: 100, allergens: ["lactose"], scalingType: "linear" },
    { name: "Tomato", quantity: 2, unit: "medium", gramsEstimate: 160, allergens: [], scalingType: "discrete" },
    { name: "Butter", quantity: 1, unit: "tsp", gramsEstimate: 5, allergens: ["lactose"], scalingType: "linear" },
  ],
  steps: ["Marinate the chicken in curd for 10 minutes.", "Cook the tomatoes down, then add the chicken for 12 minutes.", "Stir in the butter and serve."],
  tips: ["Curd instead of cream keeps it creamy for far fewer calories."],
};

export const E2E_BATCH_PREP = {
  totalMinutes: 70,
  summary: "One session covers the week's dal, gravy and chopped vegetables.",
  steps: [
    { windowLabel: "0-15 min", startMinute: 0, endMinute: 15, title: "Pressure cook the dal", detail: "2 cups of dal with turmeric, 3 whistles.", station: "Stove" },
    { windowLabel: "15-40 min", startMinute: 15, endMinute: 40, title: "Make the onion tomato base", detail: "Cook it down while the cooker cools.", station: "Stove" },
    { windowLabel: "40-70 min", startMinute: 40, endMinute: 70, title: "Chop and box the vegetables", detail: "Dry them well, so they keep for 4 days.", station: "Counter" },
  ],
  storageTips: ["Dal keeps for 3 days in the fridge."],
};
