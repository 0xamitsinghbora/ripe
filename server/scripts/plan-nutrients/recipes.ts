/**
 * Every plan food as USDA SR Legacy ingredients: grams of each in about 100 g
 * of the food as served. `build.ts` turns these into `FOOD_NUTRIENTS`.
 *
 * Names on the left are `FoodTemplate.name`; on the right, exact SR Legacy
 * descriptions (the build fails on a typo). "water" is the cooking water in
 * flour-based foods. Salt, spices used by the pinch and garnishes are left
 * out: fibre comes from each food's hand-written profile, and a plan gives
 * cooking salt as its own allowance.
 */

import type { NutrientGroup } from "../../../shared/plans/nutrients";

type Recipe = [ingredient: string, grams: number][];

// Ingredients used often.
const BROWN_RICE = "Rice, brown, long-grain, cooked (Includes foods for USDA's Food Distribution Program)";
const RICE_RAW = "Rice, white, long-grain, regular, raw, unenriched";
const URAD_RAW = "Mungo beans, mature seeds, raw";
const WHITE_RICE = "Rice, white, long-grain, regular, unenriched, cooked without salt";
const SWEET_POTATO = "Sweet potato, cooked, boiled, without skin";
const FIRM_TOFU = "Tofu, raw, firm, prepared with calcium sulfate";
const SALMON = "Fish, salmon, Atlantic, farmed, cooked, dry heat";
const EGG = "Egg, whole, cooked, hard-boiled";
const EGG_WHITE = "Egg, white, raw, fresh";
const CHICKEN = "Chicken, broilers or fryers, breast, meat only, cooked, roasted";
const OLIVE_OIL = "Oil, olive, salad or cooking";
const MUSTARD_OIL = "Oil, mustard";
const SESAME_OIL = "Oil, sesame, salad or cooking";
const VEG_OIL = "Oil, canola";
const GHEE = "Butter, Clarified butter (ghee)";
const ONION = "Onions, raw";
const TOMATO = "Tomatoes, red, ripe, raw, year round average";
const CUCUMBER = "Cucumber, with peel, raw";
const LEMON = "Lemon juice, raw";
const LIME = "Lime juice, raw";
const CORIANDER = "Coriander (cilantro) leaves, raw";
const GREEK_NONFAT = "Yogurt, Greek, plain, nonfat (Includes foods for USDA's Food Distribution Program)";
const YOGURT_LOWFAT = "Yogurt, plain, low fat";
const YOGURT_WHOLE = "Yogurt, plain, whole milk";
const SOYMILK = "Soymilk, original and vanilla, with added calcium, vitamins A and D";
const LENTILS = "Lentils, mature seeds, cooked, boiled, without salt";
const CHICKPEAS = "Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled, without salt";
const MUNG_COOKED = "Mung beans, mature seeds, cooked, boiled, without salt";
const MUNG_RAW = "Mung beans, mature seeds, raw";
const WW_FLOUR = "Wheat flour, whole-grain (Includes foods for USDA's Food Distribution Program)";
const WW_BREAD = "Bread, whole-wheat, commercially prepared";
const ALMONDS = "Nuts, almonds";
const WALNUTS = "Nuts, walnuts, english";
const PUMPKIN_SEEDS = "Seeds, pumpkin and squash seed kernels, roasted, without salt";
const FLAX = "Seeds, flaxseed";
const CHIA = "Seeds, chia seeds, dried";
const SESAME_SEEDS = "Seeds, sesame seeds, whole, roasted and toasted";
const TAHINI = "Seeds, sesame butter, tahini, from roasted and toasted kernels (most common type)";
const AVOCADO = "Avocados, raw, all commercial varieties";
const SPINACH = "Spinach, cooked, boiled, drained, without salt";
const PEPPER_RED = "Peppers, sweet, red, raw";
const PEPPER_GREEN = "Peppers, sweet, green, raw";
const PEAS = "Peas, green, frozen, cooked, boiled, drained, without salt";
const CARROT = "Carrots, raw";
const CABBAGE = "Cabbage, raw";
const GARLIC = "Garlic, raw";
const SOY_FLOUR_DEFATTED = "Soy flour, defatted";
const MINT = "Spearmint, fresh";
const TONED_MILK = "Milk, reduced fat, fluid, 2% milkfat, without added vitamin A and vitamin D";
const PANEER = "Paneer (queso blanco, unsalted)";
const PANEER_LOW_FAT = "Paneer, low-fat (cottage cheese, unsalted)";
const PANEER_SKIM = "Paneer, skimmed-milk (dry curd cottage cheese, unsalted)";

/**
 * Ingredients SR Legacy lacks, as a close food with some values replaced.
 * Paneer is an unsalted acid-set cheese: queso blanco and cottage cheese are
 * close in make, but salted, so their sodium is replaced with about milk's
 * (an unsalted fresh cheese keeps roughly the sodium of the milk it's made from).
 */
export const UNSALTED: Record<string, { from: string; sodium: number }> = {
  [PANEER]: { from: "Cheese, white, queso blanco", sodium: 40 },
  [PANEER_LOW_FAT]: { from: "Cheese, cottage, lowfat, 2% milkfat", sodium: 40 },
  [PANEER_SKIM]: { from: "Cheese, cottage, nonfat, uncreamed, dry, large or small curd", sodium: 40 },
};

/**
 * Some SR Legacy rows lack a nutrient (no amino acids for Greek yogurt or
 * besan, no vitamins for ghee). The stand-in, a close food, supplies it:
 * amino acids per gram of protein, fatty acids per gram of fat, and the rest
 * scaled by the two foods' grams of protein + carbs + fat.
 */
export const STAND_INS: Record<string, string> = {
  [GREEK_NONFAT]: YOGURT_LOWFAT,
  "Yogurt, Greek, plain, lowfat": YOGURT_LOWFAT,
  "Yogurt, Greek, plain, whole milk": YOGURT_WHOLE,
  "Chickpea flour (besan)": "Chickpeas (garbanzo beans, bengal gram), mature seeds, raw",
  "Cheese, white, queso blanco": "Cheese, mozzarella, part skim milk",
  "Plantains, yellow, raw": "Bananas, raw",
  "Plantains, green, boiled": "Bananas, raw",
  "Spelt, cooked": "Bulgur, cooked",
  "Mothbeans, mature seeds, cooked, boiled, without salt": MUNG_COOKED,
  [SOYMILK]: "Soybeans, mature seeds, cooked, boiled, with salt",
  "Beverages, almond milk, unsweetened, shelf stable": ALMONDS,
  "Pomegranates, raw": "Apples, raw, with skin (Includes foods for USDA's Food Distribution Program)",
  "Raspberries, raw": "Blueberries, raw",
  "Cabbage, kimchi": CABBAGE,
  [GHEE]: "Butter oil, anhydrous",
  [MUSTARD_OIL]: VEG_OIL,
  [WW_BREAD]: WW_FLOUR,
  "Bread, pita, whole-wheat": WW_FLOUR,
  "Tempeh, cooked": "Tempeh",
  "Gourd, white-flowered (calabash), cooked, boiled, drained, without salt": "Squash, summer, all varieties, cooked, boiled, drained, without salt",
  "Gourd, dishcloth (towelgourd), cooked, boiled, drained, without salt": "Squash, summer, all varieties, cooked, boiled, drained, without salt",
  "Fish, carp, cooked, dry heat": "Fish, tilapia, cooked, dry heat",
  "Fish, tuna, light, canned in water, without salt, drained solids": "Fish, tuna, yellowfin, fresh, cooked, dry heat",
  "Seeds, lotus seeds, dried": "Chickpeas (garbanzo beans, bengal gram), mature seeds, raw",
  "Dates, medjool": "Figs, raw",
  [FIRM_TOFU]: "Soybeans, mature seeds, cooked, boiled, with salt",
  "Pigeon peas (red gram), mature seeds, cooked, boiled, without salt": LENTILS,
};

/**
 * Rows whose values for a whole group are present but wrong: SR Legacy's soy
 * milk amino acids are partial (essential ones ~20% of protein; soy's are
 * ~40%). The donor's values replace them, scaled as stand-ins are.
 */
export const OVERRIDES: Record<string, { from: string; groups: NutrientGroup[] }> = {
  [SOYMILK]: { from: "Soybeans, mature seeds, cooked, boiled, with salt", groups: ["aminoAcids"] },
};

export const RECIPES: Record<string, Recipe> = {
  // --- East Asian ---------------------------------------------------------------
  "Steamed Brown Jasmine Rice": [[BROWN_RICE, 100]],
  "Steamed White Short-Grain Rice": [[WHITE_RICE, 100]],
  "Soba Buckwheat Noodles": [["Noodles, japanese, soba, cooked", 100]],
  "Steamed Sweet Potato (Yaki-Imo)": [[SWEET_POTATO, 100]],
  "Silken Tofu with Scallions": [["Tofu, soft, prepared with calcium sulfate and magnesium chloride (nigari)", 95], ["Soy sauce made from soy and wheat (shoyu)", 3]],
  "Pan-Seared Firm Tofu": [[FIRM_TOFU, 95], [VEG_OIL, 3]],
  "Steamed Edamame in Pods": [["Edamame, frozen, prepared", 100]],
  "Traditional Miso Soup with Wakame": [["Miso", 12], [FIRM_TOFU, 15], ["Seaweed, wakame, raw", 5], ["water", 68]],
  "Fortified Soy Milk (Unsweetened)": [[SOYMILK, 100]],
  "Baked Atlantic Salmon Fillet": [[SALMON, 100]],
  "Grilled Saba Shioyaki (Mackerel)": [["Fish, mackerel, Atlantic, cooked, dry heat", 100]],
  "Soft-Boiled Ajitsuke Eggs": [[EGG, 97], ["Soy sauce made from soy and wheat (shoyu)", 3]],
  "Ginger Teriyaki Chicken Breast": [[CHICKEN, 95], ["Soy sauce made from soy and wheat (shoyu)", 3], ["Ginger root, raw", 2]],
  "Artisan Kimchi (Fermented Napa Cabbage)": [["Cabbage, kimchi", 100]],
  "Steamed Baby Bok Choy": [["Cabbage, chinese (pak-choi), cooked, boiled, drained, without salt", 100]],
  "Stir-Fried Bok Choy & Shiitake": [["Cabbage, chinese (pak-choi), cooked, boiled, drained, without salt", 70], ["Mushrooms, shiitake, cooked, without salt", 28], [SESAME_OIL, 0.5]],
  "Seasoned Wakame & Nori Seaweed Salad": [["Seaweed, wakame, raw", 80], ["Seaweed, laver, raw", 10], [SESAME_SEEDS, 2], [CUCUMBER, 8]],
  "Crisp Asian Pear Slices": [["Pears, asian, raw", 100]],
  "Fresh Mandarin Orange": [["Tangerines, (mandarin oranges), raw", 100]],
  "Toasted Sesame Oil & Seeds": [[SESAME_SEEDS, 90], [SESAME_OIL, 6]],
  "Fresh Fuyu Persimmon": [["Persimmons, japanese, raw", 100]],

  // --- Global ---------------------------------------------------------------------
  "Grilled Chicken Breast": [[CHICKEN, 100]],
  "Baked Atlantic Salmon": [[SALMON, 100]],
  "Boiled / Poached Eggs": [[EGG, 100]],
  "Canned Light Tuna in Water": [["Fish, tuna, light, canned in water, without salt, drained solids", 100]],
  "Firm Tofu (Pan-seared)": [[FIRM_TOFU, 95], [VEG_OIL, 3]],
  "Cooked Yellow / Red Lentils": [[LENTILS, 100]],
  "Cooked Chickpeas (Garbanzo)": [[CHICKPEAS, 100]],
  "Tempeh (Steamed & Lightly Seasoned)": [["Tempeh, cooked", 100]],
  "Low-Fat Cottage Cheese": [["Cheese, cottage, lowfat, 2% milkfat", 100]],
  "Plain Greek Yogurt (0% Fat)": [[GREEK_NONFAT, 100]],
  "Fortified Soy / Almond Milk": [[SOYMILK, 70], ["Beverages, almond milk, unsweetened, shelf stable", 30]],
  "Rolled Oats (Gluten-Free)": [["Cereals, oats, regular and quick, not fortified, dry", 100]],
  "Cooked Quinoa": [["Quinoa, cooked", 100]],
  "Baked Sweet Potato": [["Sweet potato, cooked, baked in skin, flesh, without salt", 100]],
  "Whole Grain Sourdough Toast": [[WW_BREAD, 100]],
  "Steamed Fresh Broccoli": [["Broccoli, cooked, boiled, drained, without salt", 100]],
  "Sautéed Baby Spinach": [[SPINACH, 100]],
  "Mixed Salad Greens (Cucumber & Tomato)": [["Lettuce, green leaf, raw", 40], [CUCUMBER, 30], [TOMATO, 30]],
  "Roasted Asparagus Spears": [["Asparagus, cooked, boiled, drained", 100]],
  "Fresh Banana": [["Bananas, raw", 100]],
  "Mixed Blueberries & Raspberries": [["Blueberries, raw", 50], ["Raspberries, raw", 50]],
  "Crisp Red Apple": [["Apples, raw, with skin (Includes foods for USDA's Food Distribution Program)", 100]],
  "Extra Virgin Olive Oil": [[OLIVE_OIL, 100]],
  "Hass Avocado Slices": [[AVOCADO, 100]],
  "Chia & Flaxseed Mix": [[CHIA, 50], [FLAX, 50]],
  "Natural Peanut Butter": [["Peanut butter, smooth style, without salt", 100]],
  "Raw Almonds & Walnuts": [[ALMONDS, 50], [WALNUTS, 50]],
  "Roasted Pumpkin Seeds": [[PUMPKIN_SEEDS, 100]],
  "Raw Sauerkraut (Live Cultures)": [["Sauerkraut, canned, solids and liquids", 100]],
  // No plain soy yogurt in SR Legacy: fortified soy milk, cultured, is close.
  "Plain Soy Yogurt (Live Cultures)": [[SOYMILK, 100]],

  // --- Indian ----------------------------------------------------------------------
  "Whole Wheat Roti / Phulka": [[WW_FLOUR, 70], ["water", 30]],
  "Steamed Brown Rice": [[BROWN_RICE, 100]],
  "Vegetable Poha with Peanuts": [[WHITE_RICE, 70], ["Peanuts, all types, dry-roasted, without salt", 4], [ONION, 10], [PEAS, 10], [VEG_OIL, 2], [LEMON, 2]],
  "Besan (Gram Flour) Chilla": [["Chickpea flour (besan)", 45], [ONION, 8], [TOMATO, 8], [VEG_OIL, 2], ["water", 37]],
  "Moong Dal Chilla (Jain Friendly)": [[MUNG_RAW, 38], [VEG_OIL, 2], [CORIANDER, 2], ["water", 58]],
  "Masala Vegetable Oats Khichdi": [["Cereals, oats, regular and quick, not fortified, dry", 25], [MUNG_RAW, 10], [CARROT, 8], [PEAS, 8], [GHEE, 2], ["water", 47]],
  "Gluten-Free Jowar / Bajra Roti": [["Sorghum flour, whole-grain", 35], ["Millet flour", 35], ["water", 30]],
  "Boiled Sweet Potato (Shakarkandi)": [[SWEET_POTATO, 100]],
  "Raw Banana (Kacha Kela) Poriyal": [["Plantains, green, boiled", 92], ["Nuts, coconut meat, raw", 2], [VEG_OIL, 0.5]],
  "Yellow Moong Dal Tadka (Jain Friendly)": [[MUNG_COOKED, 75], [TOMATO, 8], [GHEE, 1.5], ["water", 15]],
  "Toor / Arhar Dal Fry": [["Pigeon peas (red gram), mature seeds, cooked, boiled, without salt", 80], [ONION, 6], [TOMATO, 6], [VEG_OIL, 1.5], ["water", 6]],
  "Rajma Masala (Red Kidney Beans)": [["Beans, kidney, red, mature seeds, cooked, boiled, without salt", 75], [ONION, 8], [TOMATO, 10], [VEG_OIL, 2]],
  "Chole Masala (Chickpeas Curry)": [[CHICKPEAS, 75], [ONION, 8], [TOMATO, 10], [VEG_OIL, 1.5]],
  "Kala Chana Masala (Black Chickpeas)": [[CHICKPEAS, 78], [ONION, 8], [TOMATO, 10], [VEG_OIL, 1]],
  "High-Protein Soya Chunks Curry": [[SOY_FLOUR_DEFATTED, 40], [ONION, 8], [TOMATO, 10], [VEG_OIL, 1], ["water", 41]],
  "Soya Keema (Soya Granules Bhurji)": [[SOY_FLOUR_DEFATTED, 30], [TOMATO, 15], [PEPPER_GREEN, 10], [PEAS, 8], [VEG_OIL, 2.5], ["water", 35]],
  "Sprouted Moong Chaat with Lemon": [[MUNG_COOKED, 65], ["Mung beans, mature seeds, sprouted, raw", 15], [ONION, 6], [TOMATO, 8], [CUCUMBER, 4], [LEMON, 2]],
  "Firm Tofu Masala (Pan-Seared)": [[FIRM_TOFU, 85], [TOMATO, 8], [ONION, 4], [VEG_OIL, 3]],
  "Tofu Bhurji (Scrambled Spiced Tofu)": [[FIRM_TOFU, 80], [TOMATO, 10], [PEPPER_GREEN, 8], [VEG_OIL, 2]],
  "Spiced Sattu Sharbat (Roasted Gram Drink)": [["Chickpea flour (besan)", 26], [LEMON, 3], ["water", 71]],
  // Paneer isn't in SR Legacy: see UNSALTED for the stand-ins.
  "Low-Fat Paneer Bhurji": [[PANEER, 60], [PANEER_LOW_FAT, 20], [TOMATO, 8], [ONION, 6], [PEPPER_GREEN, 6]],
  "Skimmed-Milk Paneer Tikka (Grilled)": [[PANEER_SKIM, 50], [PANEER, 18], [GREEK_NONFAT, 10], [PEPPER_GREEN, 10], [TOMATO, 10], [VEG_OIL, 1]],
  "Hung Curd (Low-Fat Chakka)": [[GREEK_NONFAT, 70], ["Yogurt, Greek, plain, lowfat", 30]],
  "Palak Paneer (Spinach Cottage Cheese)": [[SPINACH, 45], [PANEER, 40], [ONION, 6], [TOMATO, 6], [GHEE, 1.5]],
  "Fresh Homemade Dahi (Curd)": [[YOGURT_WHOLE, 60], [YOGURT_LOWFAT, 40]],
  // Indian milk isn't fortified unless the pack says +F: the plain 2% row.
  "Masala Chai (Less Sugar)": [["Beverages, tea, black, brewed, prepared with tap water", 55], [TONED_MILK, 42], ["Sugars, granulated", 3], ["Spices, cardamom", 0.2]],
  // Decoction (espresso-strength) with hot milk.
  "South Indian Filter Coffee": [["Beverages, coffee, brewed, espresso, restaurant-prepared", 25], [TONED_MILK, 72], ["Sugars, granulated", 3]],
  "Spiced Chaas (Mint-Jeera Buttermilk)": [[YOGURT_LOWFAT, 35], ["water", 63], [MINT, 1], [CORIANDER, 1]],
  "Boiled Eggs (Desi / Farm)": [[EGG, 100]],
  "Masala Egg Bhurji": [[EGG, 85], [ONION, 5], [TOMATO, 6], [VEG_OIL, 3]],
  "Egg White Bhurji (Anda Safedi)": [[EGG_WHITE, 85], [TOMATO, 8], [CORIANDER, 2], [VEG_OIL, 2], [EGG, 3]],
  "Homestyle Chicken Curry (Skinless Breast)": [["Chicken, broilers or fryers, breast, meat only, cooked, stewed", 75], [ONION, 8], [TOMATO, 10], [VEG_OIL, 2], [YOGURT_LOWFAT, 3]],
  "Tawa Grilled Chicken Tikka": [[CHICKEN, 90], [YOGURT_LOWFAT, 6], [VEG_OIL, 1], [LEMON, 1]],
  "Tawa Rohu / Surmai Fish Fillet": [["Fish, carp, cooked, dry heat", 95], [MUSTARD_OIL, 1.5], [LEMON, 2]],
  // Regional staples.
  "Steamed Idli": [[RICE_RAW, 30], [URAD_RAW, 12], ["water", 58]],
  "Plain Dosa": [[RICE_RAW, 32], [URAD_RAW, 10], [VEG_OIL, 3], ["water", 55]],
  "Sambar (Toor Dal & Vegetables)": [["Pigeon peas (red gram), mature seeds, cooked, boiled, without salt", 38], ["Drumstick pods, cooked, boiled, drained, without salt", 10], ["Pumpkin, cooked, boiled, drained, without salt", 15], [TOMATO, 10], [ONION, 8], ["Tamarinds, raw", 2], [VEG_OIL, 1.2], ["water", 15.8]],
  "Rava Upma with Vegetables": [["Semolina, unenriched", 22], [ONION, 6], [PEAS, 6], [CARROT, 4], [VEG_OIL, 3], ["water", 59]],
  "Curd Rice (Thayir Sadam)": [[WHITE_RICE, 55], [YOGURT_WHOLE, 40], [CUCUMBER, 4.5], [VEG_OIL, 0.5]],
  "Beans Poriyal with Coconut": [["Beans, snap, green, cooked, boiled, drained, without salt", 85], ["Nuts, coconut meat, raw", 6], [URAD_RAW, 1], [VEG_OIL, 2], ["water", 6]],
  "Steamed White Rice (Sona Masoori)": [[WHITE_RICE, 100]],
  "Khaman Dhokla": [["Chickpea flour (besan)", 32], [VEG_OIL, 2.5], ["Sugars, granulated", 2], [LEMON, 2], ["water", 61.5]],
  "Methi Thepla": [[WW_FLOUR, 45], ["Chickpea flour (besan)", 5], ["Spinach, raw", 8], ["Spices, fenugreek seed", 0.5], [VEG_OIL, 5], ["water", 36.5]],
  "Matki Usal (Sprouted Moth Beans)": [["Mothbeans, mature seeds, cooked, boiled, without salt", 80], [ONION, 8], [TOMATO, 8], ["Nuts, coconut meat, dried (desiccated), not sweetened", 2], [VEG_OIL, 2]],
  "Macher Jhol (Bengali Fish Curry)": [["Fish, carp, cooked, dry heat", 55], ["Potatoes, boiled, cooked without skin, flesh, without salt", 15], [TOMATO, 8], [MUSTARD_OIL, 3], ["water", 19]],
  // No-stove kitchens (noStoveOnly). Poha is flattened rice: the raw rice row.
  "Overnight Oats Soaked in Milk": [["Cereals, oats, regular and quick, not fortified, dry", 25], [TONED_MILK, 75]],
  "Dahi Poha (Soaked Flattened Rice with Curd)": [[RICE_RAW, 28], [YOGURT_WHOLE, 70], ["water", 2]],
  "Whole Wheat Atta Bread": [[WW_BREAD, 100]],
  "Fresh Paneer Cubes": [[PANEER, 100]],
  // Vrat foods (ISS-032). Soaked pearls take up about their weight in water.
  "Sabudana Khichdi (Vrat)": [["Tapioca, pearl, dry", 38], ["Potatoes, boiled, cooked without skin, flesh, without salt", 22], ["Peanuts, all types, dry-roasted, without salt", 10], [GHEE, 4], ["water", 26]],
  // Boiled potato binds the gluten-free dough.
  "Kuttu Atta Roti (Buckwheat, Vrat)": [["Buckwheat flour, whole-groat", 50], ["Potatoes, boiled, cooked without skin, flesh, without salt", 20], [GHEE, 3], ["water", 27]],
  "Rajgira Roti (Amaranth, Vrat)": [["Amaranth grain, uncooked", 50], ["Potatoes, boiled, cooked without skin, flesh, without salt", 20], [GHEE, 3], ["water", 27]],
  "Vrat Paneer Bhurji (No Onion)": [[PANEER, 60], [PANEER_LOW_FAT, 22], [TOMATO, 12], [GHEE, 0.5], [CORIANDER, 2]],
  "Vrat Aloo Jeera (Sendha Namak)": [["Potatoes, boiled, cooked without skin, flesh, without salt", 94], [GHEE, 4], [CORIANDER, 2]],
  "Toned Milk (Glass)": [[TONED_MILK, 100]],
  "Bhuna Moongphali (Roasted Peanuts)": [["Peanuts, all types, dry-roasted, without salt", 100]],
  "Sattu Shake (Roasted Gram with Milk)": [["Chickpea flour (besan)", 13], [TONED_MILK, 87]],
  // Soya chunks are defatted soy flour, extruded; soaked, they triple in weight.
  "Soya Chunks Chaat (Kettle-Soaked)": [[SOY_FLOUR_DEFATTED, 30], [ONION, 8], [TOMATO, 10], [CUCUMBER, 8], [LEMON, 2], ["water", 42]],
  "Sprouted Kala Chana Chaat": [[CHICKPEAS, 75], [ONION, 8], [TOMATO, 10], [CUCUMBER, 5], [LEMON, 2]],
  "Cholar Dal (Bengal Gram)": [[CHICKPEAS, 70], ["Nuts, coconut meat, raw", 4], [VEG_OIL, 1.5], ["Sugars, granulated", 1], ["water", 23.5]],
  "Kachumber Salad (Cucumber & Tomato with Lemon)": [[CUCUMBER, 45], [TOMATO, 40], [ONION, 10], [LEMON, 3], [CORIANDER, 2]],
  "Mixed Seasonal Sabzi (Bhindi / Gobhi / Beans)": [["Okra, cooked, boiled, drained, without salt", 32], ["Cauliflower, cooked, boiled, drained, without salt", 32], ["Beans, snap, green, cooked, boiled, drained, without salt", 32], [VEG_OIL, 2.5]],
  "Sautéed Palak (Spinach Saag)": [[SPINACH, 96], [MUSTARD_OIL, 1], [GARLIC, 1]],
  "Gajar Matar Sabzi (Carrots & Peas)": [["Carrots, cooked, boiled, drained, without salt", 55], [PEAS, 40], [VEG_OIL, 1.5]],
  "Steamed Lauki / Tori Sabzi": [["Gourd, white-flowered (calabash), cooked, boiled, drained, without salt", 50], ["Gourd, dishcloth (towelgourd), cooked, boiled, drained, without salt", 40], [TOMATO, 8], [VEG_OIL, 0.8]],
  "Fresh Banana (Kela)": [["Bananas, raw", 100]],
  "Fresh Papaya Cubes": [["Papayas, raw", 100]],
  "Fresh Mango Cubes (Aam)": [["Mangos, raw", 100]],
  "Fresh Guava / Apple": [["Guavas, common, raw", 50], ["Apples, raw, with skin (Includes foods for USDA's Food Distribution Program)", 50]],
  "Fresh Pomegranate Arils (Anar)": [["Pomegranates, raw", 100]],
  "Pure Desi Cow Ghee": [[GHEE, 100]],
  "Roasted Makhana (Fox Nuts)": [["Seeds, lotus seeds, dried", 100]],
  "Roasted Bhuna Chana (Bengal Gram)": [["Chickpea flour (besan)", 100]],
  "Roasted Soy Nuts (Masala)": [["Soybeans, mature seeds, dry roasted", 100]],
  "Raw Badam & Akhrot (Almonds & Walnuts)": [[ALMONDS, 60], [WALNUTS, 40]],
  "Roasted Flax & Pumpkin Seeds": [[FLAX, 50], [PUMPKIN_SEEDS, 50]],
  "Cold-Pressed Mustard Oil": [[MUSTARD_OIL, 100]],
  "Groundnut Oil (Moongphali Tel)": [["Oil, peanut, salad or cooking", 100]],
  "Coconut Oil (Nariyal Tel)": [["Oil, coconut", 100]],
  "Gingelly Oil (Nallennai / Til Tel)": [[SESAME_OIL, 100]],
  "Kanji (Fermented Black Carrot Drink)": [[CARROT, 15], ["Beets, raw", 5], ["Spices, mustard seed, ground", 0.5], ["water", 80]],

  // --- Latin American -----------------------------------------------------------
  "Warm Corn Tortillas (Maíz Nixtamalizado)": [["Tortillas, ready-to-bake or -fry, corn, without added salt", 100]],
  "Boiled Sweet Plantains (Plátano Macho)": [["Plantains, yellow, raw", 100]],
  "Steamed Brown Rice (Arroz Integral)": [[BROWN_RICE, 100]],
  "Simmered Black Beans (Frijoles Negros)": [["Beans, black, mature seeds, cooked, boiled, without salt", 100]],
  "Cooked Pinto Beans (Frijoles Bayos / Charros)": [["Beans, pinto, mature seeds, cooked, boiled, without salt", 100]],
  "Authentic Queso Fresco / Panela": [["Cheese, white, queso blanco", 100]],
  "Grilled Chicken Breast (Pechuga a la Plancha)": [[CHICKEN, 100]],
  "Lean Flank Steak (Carne Asada / Arrachera Magra)": [['Beef, flank, steak, separable lean only, trimmed to 0" fat, choice, cooked, broiled', 100]],
  "Huevos Revueltos (Scrambled Farm Eggs)": [[EGG, 100]],
  "Grilled White Fish (Tilapia a la Veracruzana)": [["Fish, tilapia, cooked, dry heat", 90], [TOMATO, 8], [OLIVE_OIL, 0.5]],
  "Sautéed Bell Peppers & Fajita Veggies": [[PEPPER_RED, 45], [PEPPER_GREEN, 35], [ONION, 20]],
  "Steamed Tender Nopales (Cactus Salad)": [["Nopales, cooked, without salt", 85], [TOMATO, 10], [ONION, 5]],
  "Pico de Gallo (Tomato, Cilantro & Lime)": [[TOMATO, 70], [ONION, 18], [CORIANDER, 5], [LIME, 4], ["Peppers, jalapeno, raw", 3]],
  "Fresh Papaya & Mango Slices": [["Papayas, raw", 50], ["Mangos, raw", 50]],
  "Fresh Hass Avocado Slices": [[AVOCADO, 100]],
  "Roasted Pumpkin Seeds (Pepitas de Calabaza)": [[PUMPKIN_SEEDS, 100]],
  "Requesón (Fresh Whey Cheese)": [["Cheese, ricotta, part skim milk", 100]],
  "Yogur Griego Natural (Plain Greek Yogurt)": [[GREEK_NONFAT, 100]],
  "Tofu a la Mexicana (Scrambled with Tomato & Chile)": [[FIRM_TOFU, 70], [TOMATO, 15], [ONION, 8], ["Peppers, jalapeno, raw", 3], [VEG_OIL, 2]],
  "Curtido (Fermented Cabbage Slaw)": [[CABBAGE, 75], [CARROT, 15], [ONION, 8]],

  // --- Mediterranean ----------------------------------------------------------------
  "Whole Grain Sourdough Bread": [[WW_BREAD, 100]],
  "Cooked Mediterranean Farro / Bulgur": [["Bulgur, cooked", 50], ["Spelt, cooked", 50]],
  "Steamed Brown Rice with Herbs": [[BROWN_RICE, 100]],
  "Mediterranean Herb Lentil Stew": [[LENTILS, 85], [TOMATO, 8], [CARROT, 5], [OLIVE_OIL, 0.5]],
  "Braised Rosemary Chickpeas": [[CHICKPEAS, 97], [OLIVE_OIL, 1]],
  "Authentic Strained Greek Yogurt (0% Fat)": [[GREEK_NONFAT, 100]],
  "Greek PDO Feta Cheese": [["Cheese, feta", 100]],
  "Grilled Mediterranean Sardines in Olive Oil": [["Fish, sardine, Atlantic, canned in oil, drained solids with bone", 100]],
  "Seared Wild Yellowfin Tuna Fillet": [["Fish, tuna, yellowfin, fresh, cooked, dry heat", 100]],
  "Lemon & Oregano Grilled Chicken Breast": [[CHICKEN, 98], [LEMON, 2]],
  "Poached Mediterranean Farm Eggs": [[EGG, 100]],
  "Ripe Vine Tomatoes with Fresh Basil": [[TOMATO, 100]],
  "Roasted Zucchini with Oregano & Garlic": [["Squash, summer, zucchini, includes skin, cooked, boiled, drained, without salt", 98], [GARLIC, 1]],
  "Greek Village Salad (Cucumber, Peppers & Kalamata)": [[CUCUMBER, 40], [TOMATO, 35], [PEPPER_GREEN, 12], [ONION, 6], ["Olives, ripe, canned (small-extra large)", 5], [OLIVE_OIL, 1]],
  "Fresh Purple Figs & Green Grapes": [["Figs, raw", 50], ["Grapes, red or green (European type, such as Thompson seedless), raw", 50]],
  "Fresh Valencia Orange Slices": [["Oranges, raw, all commercial varieties", 100]],
  "Raw Mediterranean Walnuts": [[WALNUTS, 100]],
  "Kalamata Black Olives": [["Olives, ripe, canned (small-extra large)", 100]],
  "Marinated Lupini Beans": [["Lupins, mature seeds, cooked, boiled, without salt", 100]],
  "Part-Skim Ricotta": [["Cheese, ricotta, part skim milk", 100]],
  "Classic Hummus (Chickpea & Tahini)": [["Hummus, home prepared", 100]],
  "Brine-Fermented Vegetables (Toursi)": [[CABBAGE, 40], [CARROT, 30], ["Cauliflower, cooked, boiled, drained, without salt", 30]],

  // --- Middle Eastern ------------------------------------------------------------------
  "Whole Wheat Flatbread / Lebanese Khubz Pita": [["Bread, pita, whole-wheat", 100]],
  "Steamed Fragrant Brown Basmati Rice": [[BROWN_RICE, 100]],
  "Creamy Chickpea Hummus with Olive Oil": [["Hummus, home prepared", 100]],
  "Shorbat Adas (Spiced Red Lentil Soup)": [[LENTILS, 80], [ONION, 5], [CARROT, 5], [OLIVE_OIL, 1], ["water", 9]],
  "Mujaddara (Brown Lentils & Rice with Crispy Onions)": [[LENTILS, 45], [BROWN_RICE, 40], [ONION, 12], [OLIVE_OIL, 2.5]],
  "Authentic Strained Labneh with Za'atar": [["Yogurt, Greek, plain, whole milk", 90], [OLIVE_OIL, 3]],
  // Halloumi isn't in SR Legacy: whole-milk mozzarella has a similar make.
  "Grilled Halloumi Cheese": [["Cheese, mozzarella, whole milk, low moisture", 100]],
  "Chicken Shish Tawook (Marinated Grilled Skewer)": [[CHICKEN, 93], [YOGURT_LOWFAT, 4], [OLIVE_OIL, 1], [LEMON, 2]],
  "Grilled Mediterranean Sea Bass Fillet": [["Fish, sea bass, mixed species, cooked, dry heat", 98], [OLIVE_OIL, 1]],
  "Boiled Eggs with Dukkah & Za'atar": [[EGG, 95], [SESAME_SEEDS, 2], [ALMONDS, 2]],
  "Persian Cucumber & Tomato Salad with Fresh Mint": [[CUCUMBER, 50], [TOMATO, 40], [ONION, 6], [MINT, 2], [LEMON, 2]],
  "Smoky Roasted Eggplant (Baba Ganoush)": [["Eggplant, cooked, boiled, drained, without salt", 88], [TAHINI, 6], [OLIVE_OIL, 1], [LEMON, 3], [GARLIC, 1]],
  "Fresh Medjool Dates & Pomegranate Arils": [["Dates, medjool", 30], ["Pomegranates, raw", 70]],
  "Pure Roasted Sesame Tahini": [[TAHINI, 100]],
  "Laban Zabadi (Strained Yogurt, 0% Fat)": [[GREEK_NONFAT, 100]],
  "Ful Medames (Stewed Fava Beans)": [["Broadbeans (fava beans), mature seeds, cooked, boiled, without salt", 92], [LEMON, 3], [GARLIC, 1], [OLIVE_OIL, 0.3]],
  "Grilled Tofu Shawarma": [[FIRM_TOFU, 85], [OLIVE_OIL, 2], [ONION, 8]],
  "Kabees Lift (Fermented Pink Turnips)": [["Turnips, raw", 92], ["Beets, raw", 8]],
  "Roasted Pistachios (Fustuq Halabi)": [["Nuts, pistachio nuts, dry roasted, without salt added", 100]],
};
