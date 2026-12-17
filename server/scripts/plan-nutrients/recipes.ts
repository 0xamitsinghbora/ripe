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

type Recipe = [ingredient: string, grams: number][];

// Ingredients used often.
const BROWN_RICE = "Rice, brown, long-grain, cooked (Includes foods for USDA's Food Distribution Program)";
const RICE_RAW = "Rice, white, long-grain, regular, raw, unenriched";
const URAD_RAW = "Mungo beans, mature seeds, raw";
const WHITE_RICE = "Rice, white, long-grain, regular, unenriched, cooked without salt";
const SWEET_POTATO = "Sweet potato, cooked, boiled, without skin";
const FIRM_TOFU = "Tofu, raw, firm, prepared with calcium sulfate";
const EGG = "Egg, whole, cooked, hard-boiled";
const EGG_WHITE = "Egg, white, raw, fresh";
const CHICKEN = "Chicken, broilers or fryers, breast, meat only, cooked, roasted";
const MUSTARD_OIL = "Oil, mustard";
const SESAME_OIL = "Oil, sesame, salad or cooking";
const VEG_OIL = "Oil, canola";
const GHEE = "Butter, Clarified butter (ghee)";
const ONION = "Onions, raw";
const TOMATO = "Tomatoes, red, ripe, raw, year round average";
const CUCUMBER = "Cucumber, with peel, raw";
const LEMON = "Lemon juice, raw";
const CORIANDER = "Coriander (cilantro) leaves, raw";
const GREEK_NONFAT = "Yogurt, Greek, plain, nonfat (Includes foods for USDA's Food Distribution Program)";
const YOGURT_LOWFAT = "Yogurt, plain, low fat";
const YOGURT_WHOLE = "Yogurt, plain, whole milk";
const CHICKPEAS = "Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled, without salt";
const MUNG_COOKED = "Mung beans, mature seeds, cooked, boiled, without salt";
const MUNG_RAW = "Mung beans, mature seeds, raw";
const WW_FLOUR = "Wheat flour, whole-grain (Includes foods for USDA's Food Distribution Program)";
const WW_BREAD = "Bread, whole-wheat, commercially prepared";
const ALMONDS = "Nuts, almonds";
const WALNUTS = "Nuts, walnuts, english";
const PUMPKIN_SEEDS = "Seeds, pumpkin and squash seed kernels, roasted, without salt";
const FLAX = "Seeds, flaxseed";
const SPINACH = "Spinach, cooked, boiled, drained, without salt";
const PEPPER_GREEN = "Peppers, sweet, green, raw";
const PEAS = "Peas, green, frozen, cooked, boiled, drained, without salt";
const CARROT = "Carrots, raw";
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
  "Chickpea flour (besan)": "Chickpeas (garbanzo beans, bengal gram), mature seeds, raw",
  "Plantains, green, boiled": "Bananas, raw",
  "Mothbeans, mature seeds, cooked, boiled, without salt": MUNG_COOKED,
  "Pomegranates, raw": "Apples, raw, with skin (Includes foods for USDA's Food Distribution Program)",
  [GHEE]: "Butter oil, anhydrous",
  [MUSTARD_OIL]: VEG_OIL,
  [WW_BREAD]: WW_FLOUR,
  "Gourd, white-flowered (calabash), cooked, boiled, drained, without salt": "Squash, summer, all varieties, cooked, boiled, drained, without salt",
  "Gourd, dishcloth (towelgourd), cooked, boiled, drained, without salt": "Squash, summer, all varieties, cooked, boiled, drained, without salt",
  "Fish, carp, cooked, dry heat": "Fish, tilapia, cooked, dry heat",
  "Seeds, lotus seeds, dried": "Chickpeas (garbanzo beans, bengal gram), mature seeds, raw",
  [FIRM_TOFU]: "Soybeans, mature seeds, cooked, boiled, with salt",
  "Pigeon peas (red gram), mature seeds, cooked, boiled, without salt": "Lentils, mature seeds, cooked, boiled, without salt",
};

export const RECIPES: Record<string, Recipe> = {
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
  // Fasting foods. Soaked pearls take up about their weight in water.
  "Sabudana Khichdi (Fasting)": [["Tapioca, pearl, dry", 38], ["Potatoes, boiled, cooked without skin, flesh, without salt", 22], ["Peanuts, all types, dry-roasted, without salt", 10], [GHEE, 4], ["water", 26]],
  // Boiled potato binds the gluten-free dough.
  "Kuttu Atta Roti (Buckwheat, Fasting)": [["Buckwheat flour, whole-groat", 50], ["Potatoes, boiled, cooked without skin, flesh, without salt", 20], [GHEE, 3], ["water", 27]],
  "Rajgira Roti (Amaranth, Fasting)": [["Amaranth grain, uncooked", 50], ["Potatoes, boiled, cooked without skin, flesh, without salt", 20], [GHEE, 3], ["water", 27]],
  "Fasting Paneer Bhurji (No Onion)": [[PANEER, 60], [PANEER_LOW_FAT, 22], [TOMATO, 12], [GHEE, 0.5], [CORIANDER, 2]],
  "Fasting Aloo Jeera (Sendha Namak)": [["Potatoes, boiled, cooked without skin, flesh, without salt", 94], [GHEE, 4], [CORIANDER, 2]],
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

};