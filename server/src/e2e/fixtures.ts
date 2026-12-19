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
