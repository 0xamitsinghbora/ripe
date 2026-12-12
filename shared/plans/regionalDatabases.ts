import type { IndianRegion, MacroNutrients } from "../domain";
import type { CulinaryPreference, DietaryPreference, Flavor, GutBenefit, Micronutrient, Texture } from "../plans";
import { getDefaultCulinaryPreference } from "../culinary";
import foodDisplayName from "./foodDisplayName";

export type { CulinaryPreference, DietaryPreference };
export { getDefaultCulinaryPreference };

export type FoodCategory =
  | "grain"
  | "protein"
  | "dairy"
  | "plant_protein"
  | "veg"
  | "fruit"
  | "fat"
  /** Tea and coffee: a cup beside a snack. */
  | "beverage";

export type BaseDietary = "veg" | "vegan" | "none";

/** When a food is eaten. */
export type MealTime = "breakfast" | "lunch" | "dinner" | "snack";

/** Indian agricultural seasons for fresh produce preference (ISS-069). */
export type IndianSeason = "summer" | "monsoon" | "winter";

/**
 * Typical values for the food as served (cooked, per 100 g), rounded; enough
 * to balance meals, not a lab analysis.
 */
export type FoodProfile = {
  /** Grams of dietary fibre per 100 g. */
  fiber: number;
  /** Grams of total sugars, milligrams of sodium (salt as cooked) and grams of saturated fat per 100 g. */
  sugar: number;
  sodium: number;
  satFat: number;
  /** Strongest flavors first; empty for plain bases like rice. */
  flavors: Flavor[];
  textures: Texture[];
  gut: GutBenefit[];
  /** Good sources per normal serving (about 15%+ of the daily value). */
  richIn: Micronutrient[];
};

export type FoodTemplate = {
  name: string;
  /** Short name for meal titles: "Greek Yogurt", not "Authentic Strained Greek Yogurt (0% Fat)". */
  label: string;
  /** Meals the food belongs in: oats at breakfast, curries at lunch and dinner. */
  meals: MealTime[];
  /**
   * Sweet and savory foods don't share a meal (no yogurt with tortillas).
   * Unset: savory for proteins and vegetables, neutral otherwise.
   */
  taste?: "sweet" | "savory";
  /** What the food brings beyond macros: fibre, flavor, texture, gut health, micronutrients. */
  profile: FoodProfile;
  category: FoodCategory;
  allergens: string[]; // e.g. ["lactose", "gluten", "nuts", "peanuts", "eggs", "soy", "shellfish", "fish", "wheat"]
  dietary: BaseDietary[]; // base dietary categories
  costTier: "budget" | "moderate" | "premium";
  costPer100g: number; // in INR if Indian locale, USD if global/international
  macrosPer100g: MacroNutrients;
  defaultGrams: number;
  /** Most of it a meal may have, below the role's cap: a bowl of hung curd, not a tub. */
  maxGrams?: number;
  /**
   * Indian foods: the parts of India where it's everyday food. Unset: eaten
   * all over India. Empty: everyday food nowhere in India (brown rice), so
   * plans prefer the staples people actually eat.
   */
  regions?: IndianRegion[];
  // Specific nutritional / cultural / religious tags
  isEgg?: boolean;
  isFishOrSeafood?: boolean;
  isMeat?: boolean; // poultry, red meat
  isPork?: boolean; // pork, lard, gelatin
  isBeef?: boolean; // beef and veal
  isRootVegetable?: boolean; // potatoes, onions, garlic, carrots, radishes, sweet potatoes
  isDairy?: boolean;
  isHalal?: boolean;
  isKosher?: boolean;
  /**
   * Only for kitchens without a stove or induction (kettle, fridge, microwave):
   * soaked, no-cook staples a hostel room lives on. A kitchen that can cook
   * gets dal, roti and sabzi instead, so its plans don't change.
   */
  noStoveOnly?: boolean;
  /**
   * Eaten on a vrat (Hindu fast) day: no grains, pulses, onion, garlic, eggs
   * or meat; sabudana, kuttu, rajgira, potato, sweet potato, dairy, fruit and
   * nuts instead, cooked with sendha namak. A vrat day draws only on these (ISS-032).
   */
  vrat?: boolean;
  /** Only on a vrat day (sabudana khichdi, kuttu roti): never in an everyday plan. */
  vratOnly?: boolean;
  /** Seasons when this Indian produce item is fresh and in season (ISS-069). */
  seasons?: IndianSeason[];
};

// ---------------------------------------------------------------------------
// 1. EAST ASIAN FOOD DATABASE
// Authentic Staples: Steamed brown/white rice, soba noodles, silken/firm tofu,
// edamame, salmon, mackerel, miso soup, kimchi, bok choy, seaweed/nori, boiled eggs.
// ---------------------------------------------------------------------------
export const EAST_ASIAN_FOOD_DATABASE: FoodTemplate[] = [
  // Grains & Carbs
  {
    name: "Steamed Brown Jasmine Rice",
    label: "Brown Rice",
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 1.8, sugar: 0.3, sodium: 5, satFat: 0.2, flavors: [], textures: ["chewy", "soft"], gut: [], richIn: ["magnesium"] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.22,
    macrosPer100g: { protein: 2.6, fat: 0.9, carbs: 23 },
    defaultGrams: 160,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Steamed White Short-Grain Rice",
    label: "Steamed Rice",
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 0.3, sugar: 0.1, sodium: 2, satFat: 0.1, flavors: [], textures: ["soft", "chewy"], gut: [], richIn: [] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.18,
    macrosPer100g: { protein: 2.4, fat: 0.3, carbs: 28 },
    defaultGrams: 160,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Soba Buckwheat Noodles",
    label: "Soba Noodles",
    taste: "savory",
    meals: ["lunch", "dinner"],
    profile: { fiber: 1.5, sugar: 0.5, sodium: 60, satFat: 0.1, flavors: ["nutty"], textures: ["chewy"], gut: [], richIn: [] },
    category: "grain",
    allergens: ["gluten", "wheat"],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 0.45,
    macrosPer100g: { protein: 5.1, fat: 0.6, carbs: 21.4 },
    defaultGrams: 180,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Steamed Sweet Potato (Yaki-Imo)",
    label: "Yaki-Imo Sweet Potato",
    meals: ["breakfast", "lunch", "dinner", "snack"],
    profile: { fiber: 3.0, sugar: 6.5, sodium: 30, satFat: 0, flavors: ["sweet"], textures: ["soft", "creamy"], gut: [], richIn: ["vitA", "potassium"] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.25,
    macrosPer100g: { protein: 1.6, fat: 0.1, carbs: 20 },
    defaultGrams: 150,
    isRootVegetable: true,
    isKosher: true,
    isHalal: true,
  },

  // Plant Proteins (Tofu, Edamame, Miso)
  {
    name: "Silken Tofu with Scallions",
    label: "Silken Tofu",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 0.3, sugar: 0.7, sodium: 150, satFat: 0.4, flavors: ["umami", "fresh"], textures: ["creamy", "soft"], gut: [], richIn: [] },
    category: "plant_protein",
    allergens: ["soy"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.4,
    macrosPer100g: { protein: 7.2, fat: 2.5, carbs: 1.8 },
    defaultGrams: 180,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Pan-Seared Firm Tofu",
    label: "Seared Tofu",
    meals: ["lunch", "dinner"],
    profile: { fiber: 2.3, sugar: 0.7, sodium: 250, satFat: 1.3, flavors: ["umami", "salty"], textures: ["crispy", "tender"], gut: [], richIn: ["calcium", "iron"] },
    category: "plant_protein",
    allergens: ["soy"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.5,
    macrosPer100g: { protein: 17.3, fat: 8.7, carbs: 2.8 },
    defaultGrams: 150,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Steamed Edamame in Pods",
    label: "Edamame",
    meals: ["lunch", "dinner", "snack"],
    profile: { fiber: 5.2, sugar: 2.2, sodium: 250, satFat: 0.6, flavors: ["salty", "nutty"], textures: ["chewy"], gut: ["prebiotic"], richIn: ["folate", "vitK", "iron"] },
    category: "plant_protein",
    allergens: ["soy"],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 0.65,
    macrosPer100g: { protein: 11.9, fat: 5.2, carbs: 8.9 },
    defaultGrams: 140,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Traditional Miso Soup with Wakame",
    label: "Miso Soup",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 0.6, sugar: 1.5, sodium: 400, satFat: 0.3, flavors: ["umami", "salty"], textures: ["liquid", "soft"], gut: ["probiotic"], richIn: ["iodine"] },
    category: "plant_protein",
    allergens: ["soy"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.35,
    macrosPer100g: { protein: 4.8, fat: 1.8, carbs: 5.2 },
    defaultGrams: 200,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Fortified Soy Milk (Unsweetened)",
    label: "Soy Milk",
    taste: "sweet",
    meals: ["breakfast", "snack"],
    profile: { fiber: 0.6, sugar: 1.0, sodium: 50, satFat: 0.2, flavors: ["sweet", "nutty"], textures: ["liquid", "creamy"], gut: [], richIn: ["calcium", "vitD", "b12"] },
    category: "dairy",
    allergens: ["soy"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.22,
    macrosPer100g: { protein: 3.3, fat: 1.8, carbs: 2.5 },
    defaultGrams: 200,
    isKosher: true,
    isHalal: true,
  },

  // Animal Proteins (Salmon, Mackerel, Tamago Eggs, Chicken)
  {
    name: "Baked Atlantic Salmon Fillet",
    label: "Baked Salmon",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 0, sugar: 0, sodium: 60, satFat: 2.5, flavors: ["umami"], textures: ["tender"], gut: [], richIn: ["omega3", "b12", "vitD"] },
    category: "protein",
    allergens: ["fish", "seafood"],
    dietary: ["none"],
    costTier: "premium",
    costPer100g: 1.8,
    macrosPer100g: { protein: 25, fat: 13, carbs: 0 },
    defaultGrams: 150,
    isFishOrSeafood: true,
    isKosher: true, // Kosher fin & scale fish
    isHalal: true,
  },
  {
    name: "Grilled Saba Shioyaki (Mackerel)",
    label: "Saba Shioyaki",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 0, sugar: 0, sodium: 450, satFat: 3.3, flavors: ["salty", "umami"], textures: ["crispy", "tender"], gut: [], richIn: ["omega3", "b12", "vitD"] },
    category: "protein",
    allergens: ["fish", "seafood"],
    dietary: ["none"],
    costTier: "moderate",
    costPer100g: 1.25,
    macrosPer100g: { protein: 24, fat: 14, carbs: 0 },
    defaultGrams: 140,
    isFishOrSeafood: true,
    isKosher: true, // Kosher fin & scale fish
    isHalal: true,
  },
  {
    name: "Soft-Boiled Ajitsuke Eggs",
    label: "Ajitama Eggs",
    meals: ["breakfast", "lunch", "dinner", "snack"],
    profile: { fiber: 0, sugar: 1.5, sodium: 450, satFat: 3.3, flavors: ["umami", "salty", "sweet"], textures: ["creamy", "soft"], gut: [], richIn: ["b12"] },
    category: "protein",
    allergens: ["eggs", "soy"],
    dietary: ["none"],
    costTier: "budget",
    costPer100g: 0.5,
    macrosPer100g: { protein: 12.6, fat: 10.6, carbs: 1.8 },
    defaultGrams: 110,
    isEgg: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Ginger Teriyaki Chicken Breast",
    label: "Teriyaki Chicken",
    meals: ["lunch", "dinner"],
    profile: { fiber: 0.2, sugar: 1.5, sodium: 450, satFat: 1.0, flavors: ["sweet", "salty", "umami"], textures: ["tender", "juicy"], gut: [], richIn: [] },
    category: "protein",
    allergens: ["soy"],
    dietary: ["none"],
    costTier: "moderate",
    costPer100g: 0.9,
    macrosPer100g: { protein: 31, fat: 3.6, carbs: 1.5 },
    defaultGrams: 160,
    isMeat: true,
    isKosher: true, // Pareve meat, kosher slaughter standard
    isHalal: true,
  },

  // Vegetables (Kimchi, Bok Choy, Nori/Seaweed, Shiitake)
  {
    name: "Artisan Kimchi (Fermented Napa Cabbage)",
    label: "Kimchi",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 1.6, sugar: 1.1, sodium: 500, satFat: 0.1, flavors: ["sour", "spicy", "salty"], textures: ["crunchy"], gut: ["probiotic"], richIn: ["vitC", "vitK"] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 0.55,
    macrosPer100g: { protein: 1.8, fat: 0.5, carbs: 3.2 },
    defaultGrams: 90,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Steamed Baby Bok Choy",
    label: "Bok Choy",
    meals: ["lunch", "dinner"],
    profile: { fiber: 1.0, sugar: 1.2, sodium: 65, satFat: 0, flavors: ["fresh", "bitter"], textures: ["crunchy", "juicy"], gut: [], richIn: ["vitA", "vitC", "vitK", "calcium"] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.38,
    macrosPer100g: { protein: 1.5, fat: 0.2, carbs: 2.2 },
    defaultGrams: 140,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Stir-Fried Bok Choy & Shiitake",
    label: "Bok Choy & Shiitake",
    meals: ["lunch", "dinner"],
    profile: { fiber: 1.8, sugar: 1.8, sodium: 300, satFat: 0.1, flavors: ["umami", "salty"], textures: ["crunchy", "chewy"], gut: ["prebiotic"], richIn: ["vitC", "vitK"] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 0.6,
    macrosPer100g: { protein: 2.2, fat: 0.4, carbs: 4.8 },
    defaultGrams: 130,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Seasoned Wakame & Nori Seaweed Salad",
    label: "Seaweed Salad",
    meals: ["breakfast", "lunch", "dinner", "snack"],
    profile: { fiber: 3.0, sugar: 5.0, sodium: 700, satFat: 0.2, flavors: ["umami", "sour", "salty"], textures: ["crunchy", "chewy"], gut: ["prebiotic"], richIn: ["iodine"] },
    category: "veg",
    allergens: ["sesame"],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 0.7,
    macrosPer100g: { protein: 3.0, fat: 1.2, carbs: 8.5 },
    defaultGrams: 75,
    isKosher: true,
    isHalal: true,
  },

  // Fruits
  {
    name: "Crisp Asian Pear Slices",
    label: "Asian Pear",
    meals: ["breakfast", "snack"],
    profile: { fiber: 3.6, sugar: 7.0, sodium: 0, satFat: 0, flavors: ["sweet"], textures: ["crunchy", "juicy"], gut: [], richIn: [] },
    category: "fruit",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 0.4,
    macrosPer100g: { protein: 0.5, fat: 0.1, carbs: 12 },
    defaultGrams: 120,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Fresh Mandarin Orange",
    label: "Mandarin",
    meals: ["breakfast", "snack"],
    profile: { fiber: 1.8, sugar: 10.6, sodium: 2, satFat: 0, flavors: ["sweet", "sour"], textures: ["juicy"], gut: [], richIn: ["vitC"] },
    category: "fruit",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.3,
    macrosPer100g: { protein: 0.8, fat: 0.3, carbs: 13 },
    defaultGrams: 110,
    isKosher: true,
    isHalal: true,
  },

  // Healthy Fats
  {
    name: "Toasted Sesame Oil & Seeds",
    label: "Sesame Oil",
    taste: "savory",
    meals: ["lunch", "dinner"],
    profile: { fiber: 6.0, sugar: 0.3, sodium: 10, satFat: 7.6, flavors: ["nutty"], textures: ["crunchy"], gut: [], richIn: [] },
    category: "fat",
    allergens: ["sesame"],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 0.95,
    macrosPer100g: { protein: 17.7, fat: 53.8, carbs: 11.6 },
    defaultGrams: 15,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Fresh Fuyu Persimmon",
    label: "Persimmon",
    meals: ["breakfast", "snack"],
    profile: { fiber: 3.6, sugar: 12.5, sodium: 1, satFat: 0, flavors: ["sweet"], textures: ["crunchy", "juicy"], gut: [], richIn: ["vitA"] },
    category: "fruit",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 0.45,
    macrosPer100g: { protein: 0.6, fat: 0.2, carbs: 18.6 },
    defaultGrams: 120,
    isKosher: true,
    isHalal: true,
  },
];

// ---------------------------------------------------------------------------
// 2. MEDITERRANEAN FOOD DATABASE
// Authentic Staples: Extra virgin olive oil, lentils, chickpeas, Greek yogurt,
// feta, sardines, wild tuna, tomatoes, zucchini, whole grain sourdough, walnuts.
// ---------------------------------------------------------------------------
export const MEDITERRANEAN_FOOD_DATABASE: FoodTemplate[] = [
  // Grains & Carbs
  {
    name: "Whole Grain Sourdough Bread",
    label: "Sourdough",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 6.0, sugar: 3.0, sodium: 450, satFat: 0.3, flavors: ["sour"], textures: ["crispy", "chewy"], gut: [], richIn: ["magnesium"] },
    category: "grain",
    allergens: ["gluten", "wheat"],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 0.5,
    macrosPer100g: { protein: 9, fat: 1.5, carbs: 49 },
    defaultGrams: 80,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Cooked Mediterranean Farro / Bulgur",
    label: "Farro",
    taste: "savory",
    meals: ["lunch", "dinner"],
    profile: { fiber: 4.5, sugar: 0.1, sodium: 150, satFat: 0.1, flavors: ["nutty"], textures: ["chewy"], gut: ["prebiotic"], richIn: ["magnesium"] },
    category: "grain",
    allergens: ["gluten", "wheat"],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 0.45,
    macrosPer100g: { protein: 4.5, fat: 0.8, carbs: 26 },
    defaultGrams: 160,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Steamed Brown Rice with Herbs",
    label: "Herbed Rice",
    taste: "savory",
    meals: ["lunch", "dinner"],
    profile: { fiber: 1.8, sugar: 0.3, sodium: 150, satFat: 0.2, flavors: ["fresh"], textures: ["chewy", "soft"], gut: [], richIn: ["magnesium"] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.22,
    macrosPer100g: { protein: 2.6, fat: 0.9, carbs: 23 },
    defaultGrams: 160,
    isKosher: true,
    isHalal: true,
  },

  // Plant Proteins (Lentils, Chickpeas)
  {
    name: "Mediterranean Herb Lentil Stew",
    label: "Lentil Stew",
    meals: ["lunch", "dinner"],
    profile: { fiber: 6.5, sugar: 2.0, sodium: 300, satFat: 0.1, flavors: ["umami", "fresh"], textures: ["soft", "liquid"], gut: ["prebiotic"], richIn: ["iron", "folate", "potassium"] },
    category: "plant_protein",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.3,
    macrosPer100g: { protein: 9.0, fat: 0.8, carbs: 20 },
    defaultGrams: 180,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Braised Rosemary Chickpeas",
    label: "Rosemary Chickpeas",
    meals: ["lunch", "dinner"],
    profile: { fiber: 7.0, sugar: 4.0, sodium: 300, satFat: 0.3, flavors: ["fresh", "nutty"], textures: ["soft"], gut: ["prebiotic"], richIn: ["folate", "iron"] },
    category: "plant_protein",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.32,
    macrosPer100g: { protein: 8.9, fat: 2.6, carbs: 27 },
    defaultGrams: 160,
    isKosher: true,
    isHalal: true,
  },

  // Dairy (Greek Yogurt, Feta)
  {
    name: "Authentic Strained Greek Yogurt (0% Fat)",
    label: "Greek Yogurt",
    taste: "sweet",
    meals: ["breakfast", "snack"],
    profile: { fiber: 0, sugar: 3.2, sodium: 36, satFat: 0.1, flavors: ["sour"], textures: ["creamy"], gut: ["probiotic"], richIn: ["calcium", "b12"] },
    category: "dairy",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "moderate",
    costPer100g: 0.7,
    macrosPer100g: { protein: 10.3, fat: 0.4, carbs: 3.6 },
    defaultGrams: 180,
    isDairy: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Greek PDO Feta Cheese",
    label: "Feta",
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner", "snack"],
    profile: { fiber: 0, sugar: 4.1, sodium: 1100, satFat: 15, flavors: ["salty", "sour"], textures: ["crumbly"], gut: [], richIn: ["calcium"] },
    category: "dairy",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "moderate",
    costPer100g: 1.1,
    macrosPer100g: { protein: 14.2, fat: 21.3, carbs: 4.1 },
    defaultGrams: 45,
    isDairy: true,
    isKosher: true,
    isHalal: true,
  },

  // Animal Proteins (Sardines, Tuna, Chicken, Eggs)
  {
    name: "Grilled Mediterranean Sardines in Olive Oil",
    label: "Grilled Sardines",
    meals: ["lunch", "dinner"],
    profile: { fiber: 0, sugar: 0, sodium: 400, satFat: 1.5, flavors: ["salty", "umami"], textures: ["tender", "crispy"], gut: [], richIn: ["omega3", "calcium", "b12", "vitD"] },
    category: "protein",
    allergens: ["fish", "seafood"],
    dietary: ["none"],
    costTier: "moderate",
    costPer100g: 1.1,
    macrosPer100g: { protein: 25, fat: 11, carbs: 0 },
    defaultGrams: 130,
    isFishOrSeafood: true,
    isKosher: true, // Kosher fin & scale fish
    isHalal: true,
  },
  {
    name: "Seared Wild Yellowfin Tuna Fillet",
    label: "Seared Tuna",
    meals: ["lunch", "dinner"],
    profile: { fiber: 0, sugar: 0, sodium: 150, satFat: 0.3, flavors: ["umami"], textures: ["tender"], gut: [], richIn: ["b12"] },
    category: "protein",
    allergens: ["fish", "seafood"],
    dietary: ["none"],
    costTier: "premium",
    costPer100g: 1.75,
    macrosPer100g: { protein: 28, fat: 1.5, carbs: 0 },
    defaultGrams: 140,
    isFishOrSeafood: true,
    isKosher: true, // Kosher fin & scale fish
    isHalal: true,
  },
  {
    name: "Lemon & Oregano Grilled Chicken Breast",
    label: "Lemon-Oregano Chicken",
    meals: ["lunch", "dinner"],
    profile: { fiber: 0.2, sugar: 0, sodium: 300, satFat: 1.0, flavors: ["sour", "fresh"], textures: ["tender", "juicy"], gut: [], richIn: [] },
    category: "protein",
    allergens: [],
    dietary: ["none"],
    costTier: "moderate",
    costPer100g: 0.85,
    macrosPer100g: { protein: 31, fat: 3.6, carbs: 0 },
    defaultGrams: 160,
    isMeat: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Poached Mediterranean Farm Eggs",
    label: "Poached Eggs",
    meals: ["breakfast", "lunch"],
    profile: { fiber: 0, sugar: 0.4, sodium: 290, satFat: 3.3, flavors: ["umami"], textures: ["soft", "creamy"], gut: [], richIn: ["b12"] },
    category: "protein",
    allergens: ["eggs"],
    dietary: ["none"],
    costTier: "budget",
    costPer100g: 0.45,
    macrosPer100g: { protein: 13, fat: 11, carbs: 1.1 },
    defaultGrams: 120,
    isEgg: true,
    isKosher: true,
    isHalal: true,
  },

  // Vegetables (Tomatoes, Zucchini, Caprese)
  {
    name: "Ripe Vine Tomatoes with Fresh Basil",
    label: "Tomatoes & Basil",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 1.2, sugar: 2.6, sodium: 100, satFat: 0, flavors: ["sweet", "sour", "fresh"], textures: ["juicy"], gut: [], richIn: ["vitC"] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.35,
    macrosPer100g: { protein: 1.1, fat: 0.2, carbs: 3.9 },
    defaultGrams: 140,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Roasted Zucchini with Oregano & Garlic",
    label: "Roasted Zucchini",
    meals: ["lunch", "dinner"],
    profile: { fiber: 1.1, sugar: 2.5, sodium: 150, satFat: 0.1, flavors: ["fresh", "umami"], textures: ["tender"], gut: [], richIn: ["vitC"] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.4,
    macrosPer100g: { protein: 1.2, fat: 0.3, carbs: 3.1 },
    defaultGrams: 140,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Greek Village Salad (Cucumber, Peppers & Kalamata)",
    label: "Greek Salad",
    meals: ["lunch", "dinner"],
    profile: { fiber: 1.5, sugar: 2.5, sodium: 350, satFat: 0.5, flavors: ["sour", "salty", "fresh"], textures: ["crunchy", "juicy"], gut: [], richIn: ["vitC", "vitK"] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 0.5,
    macrosPer100g: { protein: 1.4, fat: 2.1, carbs: 4.2 },
    defaultGrams: 130,
    isKosher: true,
    isHalal: true,
  },

  // Fruits
  {
    name: "Fresh Purple Figs & Green Grapes",
    label: "Figs & Grapes",
    meals: ["breakfast", "snack"],
    profile: { fiber: 2.0, sugar: 16, sodium: 1, satFat: 0, flavors: ["sweet"], textures: ["juicy", "soft"], gut: [], richIn: ["potassium"] },
    category: "fruit",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 0.65,
    macrosPer100g: { protein: 0.8, fat: 0.3, carbs: 18 },
    defaultGrams: 100,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Fresh Valencia Orange Slices",
    label: "Orange",
    meals: ["breakfast", "snack"],
    profile: { fiber: 2.4, sugar: 9.4, sodium: 0, satFat: 0, flavors: ["sweet", "sour"], textures: ["juicy"], gut: [], richIn: ["vitC", "folate"] },
    category: "fruit",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.25,
    macrosPer100g: { protein: 0.9, fat: 0.1, carbs: 12 },
    defaultGrams: 130,
    isKosher: true,
    isHalal: true,
  },

  // Healthy Fats (EVOO, Walnuts, Olives)
  {
    name: "Extra Virgin Olive Oil",
    label: "Olive Oil",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 0, sugar: 0, sodium: 2, satFat: 14, flavors: ["fresh", "bitter"], textures: [], gut: [], richIn: ["vitE"] },
    category: "fat",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 1.2,
    macrosPer100g: { protein: 0, fat: 100, carbs: 0 },
    defaultGrams: 15,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Raw Mediterranean Walnuts",
    label: "Walnuts",
    meals: ["breakfast", "snack"],
    profile: { fiber: 6.7, sugar: 2.6, sodium: 2, satFat: 6.1, flavors: ["nutty", "bitter"], textures: ["crunchy"], gut: [], richIn: ["omega3", "magnesium"] },
    category: "fat",
    allergens: ["nuts"],
    dietary: ["veg", "vegan", "none"],
    costTier: "premium",
    costPer100g: 1.4,
    macrosPer100g: { protein: 15, fat: 65, carbs: 14 },
    defaultGrams: 25,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Kalamata Black Olives",
    label: "Kalamata Olives",
    taste: "savory",
    meals: ["lunch", "dinner", "snack"],
    profile: { fiber: 3.3, sugar: 0, sodium: 1500, satFat: 2.0, flavors: ["salty", "sour", "bitter"], textures: ["chewy"], gut: [], richIn: ["vitE"] },
    category: "fat",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 0.85,
    macrosPer100g: { protein: 1.0, fat: 15, carbs: 6 },
    defaultGrams: 30,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Marinated Lupini Beans",
    label: "Lupini Beans",
    meals: ["lunch", "dinner", "snack"],
    profile: { fiber: 4.8, sugar: 0, sodium: 400, satFat: 0.4, flavors: ["salty", "sour"], textures: ["chewy"], gut: ["prebiotic"], richIn: ["magnesium"] },
    category: "plant_protein",
    allergens: ["lupin"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.45,
    macrosPer100g: { protein: 15.6, fat: 2.9, carbs: 9.9 },
    defaultGrams: 100,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Part-Skim Ricotta",
    label: "Ricotta",
    taste: "sweet",
    meals: ["breakfast", "lunch", "snack"],
    profile: { fiber: 0, sugar: 0.3, sodium: 100, satFat: 4.9, flavors: ["sweet"], textures: ["creamy"], gut: [], richIn: ["calcium"] },
    category: "dairy",
    allergens: ["lactose"],
    dietary: ["veg", "none"],
    costTier: "moderate",
    costPer100g: 0.7,
    macrosPer100g: { protein: 11.4, fat: 7.9, carbs: 5.1 },
    defaultGrams: 120,
    isDairy: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Classic Hummus (Chickpea & Tahini)",
    label: "Hummus",
    meals: ["breakfast", "lunch", "snack"],
    profile: { fiber: 6.0, sugar: 0.3, sodium: 380, satFat: 1.3, flavors: ["nutty", "sour"], textures: ["creamy"], gut: ["prebiotic"], richIn: ["folate"] },
    category: "plant_protein",
    allergens: ["sesame"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.4,
    macrosPer100g: { protein: 7.9, fat: 9.6, carbs: 14.3 },
    defaultGrams: 100,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Brine-Fermented Vegetables (Toursi)",
    label: "Toursi",
    meals: ["lunch", "dinner"],
    profile: { fiber: 2, sugar: 1.5, sodium: 900, satFat: 0, flavors: ["sour", "salty"], textures: ["crunchy"], gut: ["probiotic"], richIn: [] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.4,
    macrosPer100g: { protein: 1, fat: 0.2, carbs: 4 },
    defaultGrams: 70,
    isRootVegetable: true,
    isKosher: true,
    isHalal: true,
  },
];

// ---------------------------------------------------------------------------
// 3. LATIN AMERICAN FOOD DATABASE
// Authentic Staples: Black beans, pinto beans, corn tortillas, plantains,
// grilled chicken breast, lean flank steak, avocado, queso fresco, eggs.
// ---------------------------------------------------------------------------
export const LATIN_AMERICAN_FOOD_DATABASE: FoodTemplate[] = [
  // Grains & Carbs
  {
    name: "Warm Corn Tortillas (Maíz Nixtamalizado)",
    label: "Corn Tortillas",
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 6.3, sugar: 0.9, sodium: 45, satFat: 0.4, flavors: [], textures: ["soft", "chewy"], gut: [], richIn: ["calcium", "magnesium"] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.25,
    macrosPer100g: { protein: 5.7, fat: 2.8, carbs: 45 },
    defaultGrams: 90,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Boiled Sweet Plantains (Plátano Macho)",
    label: "Plantains",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 2.3, sugar: 14, sodium: 5, satFat: 0.1, flavors: ["sweet"], textures: ["soft"], gut: ["prebiotic"], richIn: ["potassium", "vitA"] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.3,
    macrosPer100g: { protein: 1.3, fat: 0.4, carbs: 31 },
    defaultGrams: 120,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Steamed Brown Rice (Arroz Integral)",
    label: "Arroz Integral",
    taste: "savory",
    meals: ["lunch", "dinner"],
    profile: { fiber: 1.8, sugar: 0.3, sodium: 150, satFat: 0.2, flavors: [], textures: ["chewy", "soft"], gut: [], richIn: ["magnesium"] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.2,
    macrosPer100g: { protein: 2.6, fat: 0.9, carbs: 23 },
    defaultGrams: 160,
    isKosher: true,
    isHalal: true,
  },

  // Plant Proteins (Black Beans, Pinto Beans)
  {
    name: "Simmered Black Beans (Frijoles Negros)",
    label: "Black Beans",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 8.7, sugar: 0.3, sodium: 240, satFat: 0.1, flavors: ["umami", "salty"], textures: ["soft", "creamy"], gut: ["prebiotic"], richIn: ["folate", "iron", "magnesium"] },
    category: "plant_protein",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.28,
    macrosPer100g: { protein: 8.9, fat: 0.5, carbs: 24 },
    defaultGrams: 170,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Cooked Pinto Beans (Frijoles Bayos / Charros)",
    label: "Pinto Beans",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 9.0, sugar: 0.3, sodium: 300, satFat: 0.2, flavors: ["umami", "spicy"], textures: ["soft"], gut: ["prebiotic"], richIn: ["folate", "iron"] },
    category: "plant_protein",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.28,
    macrosPer100g: { protein: 9.0, fat: 0.7, carbs: 26 },
    defaultGrams: 170,
    isKosher: true,
    isHalal: true,
  },

  // Dairy (Queso Fresco / Panela)
  {
    name: "Authentic Queso Fresco / Panela",
    label: "Queso Fresco",
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner", "snack"],
    profile: { fiber: 0, sugar: 2.5, sodium: 700, satFat: 10, flavors: ["salty"], textures: ["crumbly", "soft"], gut: [], richIn: ["calcium"] },
    category: "dairy",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "moderate",
    costPer100g: 0.8,
    macrosPer100g: { protein: 18.0, fat: 16.0, carbs: 2.5 },
    defaultGrams: 70,
    isDairy: true,
    isKosher: true,
    isHalal: true,
  },

  // Animal Proteins (Chicken Breast, Flank Steak, Eggs, Tilapia)
  {
    name: "Grilled Chicken Breast (Pechuga a la Plancha)",
    label: "Pollo a la Plancha",
    meals: ["lunch", "dinner"],
    profile: { fiber: 0, sugar: 0, sodium: 300, satFat: 1.0, flavors: ["salty", "umami"], textures: ["tender", "juicy"], gut: [], richIn: [] },
    category: "protein",
    allergens: [],
    dietary: ["none"],
    costTier: "moderate",
    costPer100g: 0.85,
    macrosPer100g: { protein: 31, fat: 3.6, carbs: 0 },
    defaultGrams: 160,
    isMeat: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Lean Flank Steak (Carne Asada / Arrachera Magra)",
    label: "Carne Asada",
    meals: ["lunch", "dinner"],
    profile: { fiber: 0, sugar: 0, sodium: 350, satFat: 3.0, flavors: ["umami", "salty", "sour"], textures: ["tender", "chewy"], gut: [], richIn: ["iron", "zinc", "b12"] },
    category: "protein",
    allergens: [],
    dietary: ["none"],
    costTier: "premium",
    costPer100g: 1.6,
    macrosPer100g: { protein: 28, fat: 7.5, carbs: 0 },
    defaultGrams: 140,
    isMeat: true,
    isBeef: true,
    isKosher: true, // Kosher forequarter beef standard
    isHalal: true,
  },
  {
    name: "Huevos Revueltos (Scrambled Farm Eggs)",
    label: "Huevos Revueltos",
    meals: ["breakfast"],
    profile: { fiber: 0, sugar: 1.0, sodium: 300, satFat: 3.3, flavors: ["umami", "salty"], textures: ["soft"], gut: [], richIn: ["b12"] },
    category: "protein",
    allergens: ["eggs"],
    dietary: ["none"],
    costTier: "budget",
    costPer100g: 0.45,
    macrosPer100g: { protein: 12.6, fat: 11, carbs: 1.1 },
    defaultGrams: 120,
    isEgg: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Grilled White Fish (Tilapia a la Veracruzana)",
    label: "Pescado Veracruzana",
    meals: ["lunch", "dinner"],
    profile: { fiber: 0.5, sugar: 1.5, sodium: 350, satFat: 0.8, flavors: ["sour", "salty", "fresh"], textures: ["tender"], gut: [], richIn: ["b12"] },
    category: "protein",
    allergens: ["fish", "seafood"],
    dietary: ["none"],
    costTier: "moderate",
    costPer100g: 0.95,
    macrosPer100g: { protein: 26, fat: 2.7, carbs: 0 },
    defaultGrams: 150,
    isFishOrSeafood: true,
    isKosher: true,
    isHalal: true,
  },

  // Vegetables (Fajita Veggies, Nopales, Pico de Gallo)
  {
    name: "Sautéed Bell Peppers & Fajita Veggies",
    label: "Fajita Veggies",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 1.8, sugar: 3.5, sodium: 200, satFat: 0.1, flavors: ["sweet", "umami"], textures: ["tender"], gut: [], richIn: ["vitC", "vitA"] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.4,
    macrosPer100g: { protein: 1.2, fat: 0.4, carbs: 5.5 },
    defaultGrams: 130,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Steamed Tender Nopales (Cactus Salad)",
    label: "Nopales",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 2.2, sugar: 1.1, sodium: 150, satFat: 0, flavors: ["sour", "fresh"], textures: ["tender", "crunchy"], gut: [], richIn: ["calcium"] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.35,
    macrosPer100g: { protein: 1.4, fat: 0.1, carbs: 3.3 },
    defaultGrams: 130,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Pico de Gallo (Tomato, Cilantro & Lime)",
    label: "Pico de Gallo",
    meals: ["breakfast", "lunch", "dinner", "snack"],
    profile: { fiber: 1.5, sugar: 2.5, sodium: 250, satFat: 0, flavors: ["sour", "fresh", "spicy"], textures: ["crunchy", "juicy"], gut: [], richIn: ["vitC"] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.3,
    macrosPer100g: { protein: 1.1, fat: 0.2, carbs: 4.2 },
    defaultGrams: 110,
    isKosher: true,
    isHalal: true,
  },

  // Fruits
  {
    name: "Fresh Papaya & Mango Slices",
    label: "Papaya & Mango",
    meals: ["breakfast", "snack"],
    profile: { fiber: 1.7, sugar: 11, sodium: 3, satFat: 0, flavors: ["sweet"], textures: ["juicy", "soft"], gut: [], richIn: ["vitC", "vitA"] },
    category: "fruit",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.35,
    macrosPer100g: { protein: 0.7, fat: 0.2, carbs: 14 },
    defaultGrams: 130,
    isKosher: true,
    isHalal: true,
  },

  // Healthy Fats (Avocado, Pepitas)
  {
    name: "Fresh Hass Avocado Slices",
    label: "Avocado",
    meals: ["breakfast", "lunch", "dinner", "snack"],
    profile: { fiber: 6.7, sugar: 0.7, sodium: 7, satFat: 2.1, flavors: ["nutty"], textures: ["creamy"], gut: [], richIn: ["potassium", "folate", "vitE", "vitK"] },
    category: "fat",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 0.95,
    macrosPer100g: { protein: 2.0, fat: 15, carbs: 8.5 },
    defaultGrams: 60,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Roasted Pumpkin Seeds (Pepitas de Calabaza)",
    label: "Pepitas",
    meals: ["lunch", "dinner", "snack"],
    profile: { fiber: 6.0, sugar: 1.4, sodium: 250, satFat: 8.7, flavors: ["nutty", "salty"], textures: ["crunchy"], gut: [], richIn: ["magnesium", "zinc", "iron"] },
    category: "fat",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 0.75,
    macrosPer100g: { protein: 30, fat: 49, carbs: 10 },
    defaultGrams: 25,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Requesón (Fresh Whey Cheese)",
    label: "Requesón",
    taste: "savory",
    meals: ["breakfast", "lunch", "snack"],
    profile: { fiber: 0, sugar: 3.0, sodium: 250, satFat: 2.8, flavors: ["salty"], textures: ["creamy", "soft"], gut: [], richIn: ["calcium"] },
    category: "dairy",
    allergens: ["lactose"],
    dietary: ["veg", "none"],
    costTier: "budget",
    costPer100g: 0.55,
    macrosPer100g: { protein: 11.5, fat: 4.5, carbs: 3.5 },
    defaultGrams: 120,
    isDairy: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Yogur Griego Natural (Plain Greek Yogurt)",
    label: "Yogur Griego",
    taste: "sweet",
    meals: ["breakfast", "snack"],
    profile: { fiber: 0, sugar: 3.2, sodium: 36, satFat: 0.1, flavors: ["sour"], textures: ["creamy"], gut: ["probiotic"], richIn: ["calcium", "b12"] },
    category: "dairy",
    allergens: ["lactose"],
    dietary: ["veg", "none"],
    costTier: "moderate",
    costPer100g: 0.6,
    macrosPer100g: { protein: 10, fat: 0.4, carbs: 3.6 },
    defaultGrams: 170,
    isDairy: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Tofu a la Mexicana (Scrambled with Tomato & Chile)",
    label: "Tofu a la Mexicana",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 1.5, sugar: 1.5, sodium: 300, satFat: 1.0, flavors: ["spicy", "umami"], textures: ["soft"], gut: [], richIn: ["calcium", "iron"] },
    category: "plant_protein",
    allergens: ["soy"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.5,
    macrosPer100g: { protein: 13, fat: 7, carbs: 4 },
    defaultGrams: 150,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Curtido (Fermented Cabbage Slaw)",
    label: "Curtido",
    meals: ["lunch", "dinner"],
    profile: { fiber: 2.5, sugar: 2.0, sodium: 600, satFat: 0, flavors: ["sour", "salty", "spicy"], textures: ["crunchy"], gut: ["probiotic"], richIn: ["vitC", "vitK"] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.3,
    macrosPer100g: { protein: 1.2, fat: 0.2, carbs: 5 },
    defaultGrams: 80,
    isRootVegetable: true,
    isKosher: true,
    isHalal: true,
  },
];

// ---------------------------------------------------------------------------
// 4. MIDDLE EASTERN FOOD DATABASE
// Authentic Staples: Hummus, tahini, lentil soups (shorbat adas), mujaddara,
// labneh, chicken shish tawook, halloumi, cucumbers, flatbreads.
// ---------------------------------------------------------------------------
export const MIDDLE_EASTERN_FOOD_DATABASE: FoodTemplate[] = [
  // Grains & Flatbreads
  {
    name: "Whole Wheat Flatbread / Lebanese Khubz Pita",
    label: "Pita",
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 7.4, sugar: 1.5, sodium: 500, satFat: 0.3, flavors: [], textures: ["soft", "chewy"], gut: [], richIn: ["magnesium", "iron"] },
    category: "grain",
    allergens: ["gluten", "wheat"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.3,
    macrosPer100g: { protein: 9.8, fat: 1.2, carbs: 55 },
    defaultGrams: 80,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Steamed Fragrant Brown Basmati Rice",
    label: "Basmati Rice",
    taste: "savory",
    meals: ["lunch", "dinner"],
    profile: { fiber: 1.8, sugar: 0.3, sodium: 150, satFat: 0.2, flavors: [], textures: ["soft"], gut: [], richIn: ["magnesium"] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.22,
    macrosPer100g: { protein: 2.7, fat: 0.8, carbs: 24 },
    defaultGrams: 160,
    isKosher: true,
    isHalal: true,
  },

  // Plant Proteins (Hummus, Shorbat Adas, Mujaddara)
  {
    name: "Creamy Chickpea Hummus with Olive Oil",
    label: "Hummus",
    meals: ["breakfast", "lunch", "dinner", "snack"],
    profile: { fiber: 6.0, sugar: 0.3, sodium: 380, satFat: 1.3, flavors: ["nutty", "sour"], textures: ["creamy"], gut: ["prebiotic"], richIn: ["folate"] },
    category: "plant_protein",
    allergens: ["sesame"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.45,
    macrosPer100g: { protein: 7.9, fat: 9.6, carbs: 14.3 },
    defaultGrams: 110,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Shorbat Adas (Spiced Red Lentil Soup)",
    label: "Shorbat Adas",
    meals: ["lunch", "dinner"],
    profile: { fiber: 4.0, sugar: 1.5, sodium: 350, satFat: 0.2, flavors: ["umami", "sour"], textures: ["liquid", "creamy"], gut: ["prebiotic"], richIn: ["iron", "folate"] },
    category: "plant_protein",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.3,
    macrosPer100g: { protein: 8.5, fat: 1.5, carbs: 19 },
    defaultGrams: 200,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Mujaddara (Brown Lentils & Rice with Crispy Onions)",
    label: "Mujaddara",
    meals: ["lunch", "dinner"],
    profile: { fiber: 5.0, sugar: 2.0, sodium: 300, satFat: 0.5, flavors: ["umami", "sweet"], textures: ["crispy", "soft"], gut: ["prebiotic"], richIn: ["iron", "folate"] },
    category: "plant_protein",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.35,
    macrosPer100g: { protein: 6.8, fat: 3.5, carbs: 28 },
    defaultGrams: 180,
    isRootVegetable: true, // Cooked with onions
    isKosher: true,
    isHalal: true,
  },

  // Dairy (Labneh, Halloumi)
  {
    name: "Authentic Strained Labneh with Za'atar",
    label: "Labneh",
    taste: "savory",
    meals: ["breakfast", "snack"],
    profile: { fiber: 0, sugar: 3.5, sodium: 450, satFat: 5.5, flavors: ["sour", "salty"], textures: ["creamy"], gut: ["probiotic"], richIn: ["calcium"] },
    category: "dairy",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "moderate",
    costPer100g: 0.8,
    macrosPer100g: { protein: 9.0, fat: 8.5, carbs: 4.2 },
    defaultGrams: 90,
    isDairy: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Grilled Halloumi Cheese",
    label: "Halloumi",
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 0, sugar: 2.0, sodium: 1200, satFat: 17, flavors: ["salty"], textures: ["chewy", "crispy"], gut: [], richIn: ["calcium"] },
    category: "dairy",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "premium",
    costPer100g: 1.35,
    macrosPer100g: { protein: 21, fat: 26, carbs: 2.0 },
    defaultGrams: 50,
    isDairy: true,
    isKosher: true,
    isHalal: true,
  },

  // Animal Proteins (Shish Tawook, Fish, Eggs)
  {
    name: "Chicken Shish Tawook (Marinated Grilled Skewer)",
    label: "Shish Tawook",
    meals: ["lunch", "dinner"],
    profile: { fiber: 0.3, sugar: 0.5, sodium: 400, satFat: 1.2, flavors: ["sour", "umami"], textures: ["tender", "juicy"], gut: [], richIn: [] },
    category: "protein",
    allergens: [],
    dietary: ["none"],
    costTier: "moderate",
    costPer100g: 0.95,
    macrosPer100g: { protein: 30, fat: 4.5, carbs: 1.0 },
    defaultGrams: 160,
    isMeat: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Grilled Mediterranean Sea Bass Fillet",
    label: "Grilled Sea Bass",
    meals: ["lunch", "dinner"],
    profile: { fiber: 0, sugar: 0, sodium: 250, satFat: 1.1, flavors: ["fresh"], textures: ["tender", "crispy"], gut: [], richIn: ["b12", "omega3"] },
    category: "protein",
    allergens: ["fish", "seafood"],
    dietary: ["none"],
    costTier: "premium",
    costPer100g: 1.8,
    macrosPer100g: { protein: 24, fat: 5, carbs: 0 },
    defaultGrams: 140,
    isFishOrSeafood: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Boiled Eggs with Dukkah & Za'atar",
    label: "Eggs with Dukkah",
    meals: ["breakfast", "lunch", "snack"],
    profile: { fiber: 1.5, sugar: 0.5, sodium: 300, satFat: 3.3, flavors: ["nutty", "salty"], textures: ["creamy", "crunchy"], gut: [], richIn: ["b12"] },
    category: "protein",
    allergens: ["eggs"],
    dietary: ["none"],
    costTier: "budget",
    costPer100g: 0.45,
    macrosPer100g: { protein: 13, fat: 11, carbs: 1.1 },
    defaultGrams: 120,
    isEgg: true,
    isKosher: true,
    isHalal: true,
  },

  // Vegetables (Cucumbers, Baba Ganoush, Tabbouleh)
  {
    name: "Persian Cucumber & Tomato Salad with Fresh Mint",
    label: "Cucumber-Tomato Salad",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 1.0, sugar: 2.2, sodium: 150, satFat: 0, flavors: ["fresh", "sour"], textures: ["crunchy", "juicy"], gut: [], richIn: ["vitC"] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.35,
    macrosPer100g: { protein: 1.2, fat: 0.2, carbs: 3.5 },
    defaultGrams: 140,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Smoky Roasted Eggplant (Baba Ganoush)",
    label: "Baba Ganoush",
    meals: ["lunch", "dinner", "snack"],
    profile: { fiber: 3.0, sugar: 2.5, sodium: 300, satFat: 0.7, flavors: ["umami", "nutty"], textures: ["creamy"], gut: [], richIn: [] },
    category: "veg",
    allergens: ["sesame"],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 0.55,
    macrosPer100g: { protein: 2.1, fat: 4.8, carbs: 6.2 },
    defaultGrams: 100,
    isKosher: true,
    isHalal: true,
  },

  // Fruits (Dates, Pomegranate)
  {
    name: "Fresh Medjool Dates & Pomegranate Arils",
    label: "Dates & Pomegranate",
    meals: ["breakfast", "snack"],
    profile: { fiber: 6.0, sugar: 24, sodium: 1, satFat: 0.1, flavors: ["sweet"], textures: ["chewy", "juicy"], gut: [], richIn: ["potassium"] },
    category: "fruit",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 0.75,
    macrosPer100g: { protein: 1.8, fat: 0.8, carbs: 28 },
    defaultGrams: 70,
    isKosher: true,
    isHalal: true,
  },

  // Healthy Fats (Tahini, Extra Virgin Olive Oil)
  {
    name: "Pure Roasted Sesame Tahini",
    label: "Tahini",
    taste: "savory",
    meals: ["lunch", "dinner"],
    profile: { fiber: 9.3, sugar: 0.5, sodium: 30, satFat: 7.5, flavors: ["nutty", "bitter"], textures: ["creamy"], gut: [], richIn: ["magnesium"] },
    category: "fat",
    allergens: ["sesame"],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 0.8,
    macrosPer100g: { protein: 17, fat: 54, carbs: 21 },
    defaultGrams: 20,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Extra Virgin Olive Oil",
    label: "Olive Oil",
    meals: ["lunch", "dinner"],
    profile: { fiber: 0, sugar: 0, sodium: 2, satFat: 14, flavors: ["fresh", "bitter"], textures: [], gut: [], richIn: ["vitE"] },
    category: "fat",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 1.2,
    macrosPer100g: { protein: 0, fat: 100, carbs: 0 },
    defaultGrams: 12,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Laban Zabadi (Strained Yogurt, 0% Fat)",
    label: "Strained Yogurt",
    taste: "sweet",
    meals: ["breakfast", "snack"],
    profile: { fiber: 0, sugar: 3.2, sodium: 40, satFat: 0.1, flavors: ["sour"], textures: ["creamy"], gut: ["probiotic"], richIn: ["calcium", "b12"] },
    category: "dairy",
    allergens: ["lactose"],
    dietary: ["veg", "none"],
    costTier: "budget",
    costPer100g: 0.5,
    macrosPer100g: { protein: 10, fat: 0.4, carbs: 3.6 },
    defaultGrams: 170,
    isDairy: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Ful Medames (Stewed Fava Beans)",
    label: "Ful Medames",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 5.4, sugar: 1.5, sodium: 350, satFat: 0.1, flavors: ["umami", "sour"], textures: ["soft", "creamy"], gut: ["prebiotic"], richIn: ["folate", "iron"] },
    category: "plant_protein",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.3,
    macrosPer100g: { protein: 7.6, fat: 0.4, carbs: 19.6 },
    defaultGrams: 200,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Grilled Tofu Shawarma",
    label: "Tofu Shawarma",
    meals: ["lunch", "dinner"],
    profile: { fiber: 1.5, sugar: 1.0, sodium: 350, satFat: 1.2, flavors: ["spicy", "umami"], textures: ["crispy", "tender"], gut: [], richIn: ["calcium", "iron"] },
    category: "plant_protein",
    allergens: ["soy"],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 0.6,
    macrosPer100g: { protein: 15, fat: 8, carbs: 4 },
    defaultGrams: 150,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Kabees Lift (Fermented Pink Turnips)",
    label: "Pickled Turnips",
    meals: ["lunch", "dinner"],
    profile: { fiber: 1.8, sugar: 3.0, sodium: 1000, satFat: 0, flavors: ["sour", "salty"], textures: ["crunchy"], gut: ["probiotic"], richIn: ["vitC"] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.3,
    macrosPer100g: { protein: 0.9, fat: 0.1, carbs: 6 },
    defaultGrams: 60,
    isRootVegetable: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Roasted Pistachios (Fustuq Halabi)",
    label: "Pistachios",
    meals: ["breakfast", "snack"],
    profile: { fiber: 10.6, sugar: 7.7, sodium: 250, satFat: 5.5, flavors: ["nutty", "salty"], textures: ["crunchy"], gut: ["prebiotic"], richIn: ["vitE", "potassium"] },
    category: "fat",
    allergens: ["nuts"],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 2.2,
    macrosPer100g: { protein: 20, fat: 45, carbs: 28 },
    defaultGrams: 25,
    isKosher: true,
    isHalal: true,
  },
];

// ---------------------------------------------------------------------------
// 5. LOCALIZED INDIAN FOOD DATABASE (INR Pricing & Authentic Desi Staples)
// Enhanced with Jain root-vegetable flags and cultural tags.
// ---------------------------------------------------------------------------
export const INDIAN_FOOD_DATABASE: FoodTemplate[] = [
  // Grains & Carbs
  {
    name: "Whole Wheat Roti / Phulka",
    label: "Roti",
    // Eaten everywhere, but the everyday staple of the wheat belt.
    regions: ["north", "west"],
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 6.0, sugar: 1.5, sodium: 150, satFat: 0.3, flavors: [], textures: ["soft", "chewy"], gut: [], richIn: ["magnesium"] },
    category: "grain",
    allergens: ["gluten", "wheat"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 5,
    macrosPer100g: { protein: 9.5, fat: 1.5, carbs: 48 },
    defaultGrams: 100,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Steamed Brown Rice",
    label: "Brown Rice",
    regions: [],
    taste: "savory",
    meals: ["lunch", "dinner"],
    profile: { fiber: 1.8, sugar: 0.3, sodium: 5, satFat: 0.2, flavors: [], textures: ["chewy", "soft"], gut: [], richIn: ["magnesium"] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 6,
    macrosPer100g: { protein: 2.6, fat: 0.9, carbs: 23 },
    defaultGrams: 160,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Vegetable Poha with Peanuts",
    label: "Poha",
    regions: ["west"],
    taste: "savory",
    meals: ["breakfast"],
    profile: { fiber: 2.0, sugar: 1.5, sodium: 300, satFat: 0.6, flavors: ["sour", "spicy"], textures: ["soft", "crunchy"], gut: [], richIn: ["iron"] },
    category: "grain",
    allergens: ["peanuts", "nuts"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 7,
    macrosPer100g: { protein: 4.5, fat: 3.5, carbs: 32 },
    defaultGrams: 160,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Besan (Gram Flour) Chilla",
    label: "Besan Chilla",
    regions: ["north", "west"],
    taste: "savory",
    meals: ["breakfast", "snack"],
    profile: { fiber: 5.0, sugar: 2.0, sodium: 350, satFat: 0.6, flavors: ["spicy", "salty"], textures: ["crispy", "soft"], gut: ["prebiotic"], richIn: ["folate", "iron"] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 10,
    macrosPer100g: { protein: 11, fat: 4.5, carbs: 29 },
    defaultGrams: 150,
    isKosher: true,
    isHalal: true,
  },
  {
    // Soaked, ground yellow moong cooked on a lightly oiled tawa, with ginger,
    // green chilli and coriander (no onion, so Jain-friendly).
    name: "Moong Dal Chilla (Jain Friendly)",
    label: "Moong Dal Chilla",
    taste: "savory",
    meals: ["breakfast", "snack"],
    profile: { fiber: 3.5, sugar: 1.5, sodium: 300, satFat: 0.4, flavors: ["spicy", "fresh"], textures: ["soft", "crispy"], gut: ["prebiotic"], richIn: ["folate", "iron", "magnesium"] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 9,
    macrosPer100g: { protein: 10, fat: 3.0, carbs: 22 },
    defaultGrams: 150,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Masala Vegetable Oats Khichdi",
    label: "Oats Khichdi",
    taste: "savory",
    meals: ["breakfast", "dinner"],
    profile: { fiber: 3.5, sugar: 2.0, sodium: 350, satFat: 0.8, flavors: ["spicy", "umami"], textures: ["soft", "creamy"], gut: ["prebiotic"], richIn: ["magnesium"] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 12,
    macrosPer100g: { protein: 6.5, fat: 3.5, carbs: 34 },
    defaultGrams: 180,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Gluten-Free Jowar / Bajra Roti",
    label: "Jowar Roti",
    regions: ["west"],
    taste: "savory",
    meals: ["lunch", "dinner"],
    profile: { fiber: 6.3, sugar: 1.0, sodium: 120, satFat: 0.3, flavors: ["nutty"], textures: ["chewy"], gut: [], richIn: ["iron", "magnesium"] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 7,
    macrosPer100g: { protein: 8.5, fat: 1.8, carbs: 46 },
    defaultGrams: 100,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Boiled Sweet Potato (Shakarkandi)",
    label: "Shakarkandi",
    meals: ["breakfast", "lunch", "snack"],
    profile: { fiber: 3.0, sugar: 6.5, sodium: 30, satFat: 0, flavors: ["sweet"], textures: ["soft"], gut: [], richIn: ["vitA", "potassium"] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 6,
    macrosPer100g: { protein: 1.6, fat: 0.2, carbs: 20 },
    defaultGrams: 150,
    isRootVegetable: true,
    isKosher: true,
    isHalal: true,
    vrat: true,
  },
  {
    name: "Raw Banana (Kacha Kela) Poriyal",
    label: "Kacha Kela Poriyal",
    regions: ["south"],
    taste: "savory",
    meals: ["lunch", "dinner"],
    profile: { fiber: 2.6, sugar: 2.0, sodium: 250, satFat: 0.1, flavors: ["salty", "spicy"], textures: ["tender"], gut: ["prebiotic"], richIn: ["potassium"] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 7,
    macrosPer100g: { protein: 1.4, fat: 0.2, carbs: 26 },
    defaultGrams: 140,
    isRootVegetable: false, // Traditional Jain substitute for potato
    isKosher: true,
    isHalal: true,
  },

  // Plant Proteins (Dals, Legumes & Soya)
  {
    name: "Yellow Moong Dal Tadka (Jain Friendly)",
    label: "Moong Dal",
    meals: ["lunch", "dinner"],
    profile: { fiber: 3.5, sugar: 1.0, sodium: 350, satFat: 0.8, flavors: ["umami", "spicy"], textures: ["liquid", "soft"], gut: ["prebiotic"], richIn: ["folate"] },
    category: "plant_protein",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 10,
    macrosPer100g: { protein: 7.2, fat: 1.8, carbs: 18 },
    defaultGrams: 180,
    isRootVegetable: false, // Made without onion/garlic
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Toor / Arhar Dal Fry",
    label: "Toor Dal",
    meals: ["lunch", "dinner"],
    profile: { fiber: 4.0, sugar: 1.5, sodium: 350, satFat: 0.9, flavors: ["umami", "spicy", "sour"], textures: ["liquid", "soft"], gut: ["prebiotic"], richIn: ["folate"] },
    category: "plant_protein",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 11,
    macrosPer100g: { protein: 7.0, fat: 2.0, carbs: 19 },
    defaultGrams: 180,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Rajma Masala (Red Kidney Beans)",
    label: "Rajma",
    regions: ["north"],
    meals: ["lunch", "dinner"],
    profile: { fiber: 6.4, sugar: 2.5, sodium: 380, satFat: 0.5, flavors: ["spicy", "umami"], textures: ["soft", "creamy"], gut: ["prebiotic"], richIn: ["folate", "iron"] },
    category: "plant_protein",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 12,
    macrosPer100g: { protein: 8.5, fat: 2.5, carbs: 22 },
    defaultGrams: 170,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Chole Masala (Chickpeas Curry)",
    label: "Chole",
    regions: ["north"],
    meals: ["lunch", "dinner"],
    profile: { fiber: 6.5, sugar: 3.0, sodium: 400, satFat: 0.5, flavors: ["spicy", "sour"], textures: ["soft"], gut: ["prebiotic"], richIn: ["folate", "iron"] },
    category: "plant_protein",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 12,
    macrosPer100g: { protein: 8.8, fat: 2.8, carbs: 25 },
    defaultGrams: 170,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Kala Chana Masala (Black Chickpeas)",
    label: "Kala Chana",
    meals: ["lunch", "dinner"],
    profile: { fiber: 7.0, sugar: 2.5, sodium: 380, satFat: 0.4, flavors: ["spicy", "umami"], textures: ["chewy"], gut: ["prebiotic"], richIn: ["iron", "folate"] },
    category: "plant_protein",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 10,
    macrosPer100g: { protein: 9.0, fat: 2.2, carbs: 24 },
    defaultGrams: 170,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "High-Protein Soya Chunks Curry",
    label: "Soya Chunks Curry",
    meals: ["lunch", "dinner"],
    profile: { fiber: 5.0, sugar: 3.0, sodium: 400, satFat: 0.3, flavors: ["spicy", "umami"], textures: ["chewy"], gut: ["prebiotic"], richIn: ["iron"] },
    category: "plant_protein",
    allergens: ["soy"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 10,
    macrosPer100g: { protein: 22, fat: 1.5, carbs: 16 },
    defaultGrams: 140,
    isKosher: true,
    isHalal: true,
  },
  {
    // Soya granules soaked and cooked dry with tomato, capsicum, peas and
    // spices; a teaspoon of oil per serving. No onion or garlic.
    name: "Soya Keema (Soya Granules Bhurji)",
    label: "Soya Keema",
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 4.5, sugar: 3.0, sodium: 360, satFat: 0.5, flavors: ["spicy", "umami"], textures: ["crumbly", "chewy"], gut: ["prebiotic"], richIn: ["iron", "magnesium", "folate"] },
    category: "plant_protein",
    allergens: ["soy"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 11,
    macrosPer100g: { protein: 17, fat: 3.5, carbs: 11 },
    defaultGrams: 140,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Sprouted Moong Chaat with Lemon",
    label: "Sprouts Chaat",
    meals: ["breakfast", "lunch", "snack"],
    profile: { fiber: 2.5, sugar: 3.5, sodium: 300, satFat: 0.1, flavors: ["sour", "spicy", "fresh"], textures: ["crunchy"], gut: ["prebiotic"], richIn: ["folate", "vitC"] },
    category: "plant_protein",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 9,
    macrosPer100g: { protein: 7.0, fat: 0.6, carbs: 19 },
    defaultGrams: 140,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Firm Tofu Masala (Pan-Seared)",
    label: "Tofu Masala",
    meals: ["lunch", "dinner"],
    profile: { fiber: 2.3, sugar: 1.5, sodium: 380, satFat: 1.3, flavors: ["spicy", "umami"], textures: ["tender", "crispy"], gut: [], richIn: ["calcium", "iron"] },
    category: "plant_protein",
    allergens: ["soy"],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 22,
    macrosPer100g: { protein: 17, fat: 8.5, carbs: 2.8 },
    defaultGrams: 140,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Tofu Bhurji (Scrambled Spiced Tofu)",
    label: "Tofu Bhurji",
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 2.0, sugar: 1.2, sodium: 320, satFat: 1.0, flavors: ["spicy", "umami"], textures: ["crumbly", "soft"], gut: [], richIn: ["calcium", "iron"] },
    category: "plant_protein",
    allergens: ["soy"],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 20,
    macrosPer100g: { protein: 17.5, fat: 6.5, carbs: 3.5 },
    defaultGrams: 140,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
  },
  {
    // Bihar and eastern UP's roasted chana sattu stirred into chilled water with lemon and cumin.
    name: "Spiced Sattu Sharbat (Roasted Gram Drink)",
    label: "Sattu Sharbat",
    regions: ["east", "north"],
    taste: "savory",
    meals: ["breakfast", "snack"],
    profile: { fiber: 2.5, sugar: 0.5, sodium: 180, satFat: 0.2, flavors: ["sour", "nutty", "salty"], textures: ["liquid"], gut: ["prebiotic"], richIn: ["iron", "folate", "magnesium"] },
    category: "plant_protein",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 7,
    macrosPer100g: { protein: 6.5, fat: 1.5, carbs: 14.5 },
    defaultGrams: 250,
    maxGrams: 300,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
  },

  // Dairy (Paneer, Curd, Chaas)
  {
    name: "Low-Fat Paneer Bhurji",
    label: "Paneer Bhurji",
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 0.5, sugar: 2.5, sodium: 350, satFat: 6.5, flavors: ["spicy", "salty"], textures: ["crumbly", "soft"], gut: [], richIn: ["calcium"] },
    category: "dairy",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "moderate",
    costPer100g: 38,
    macrosPer100g: { protein: 19, fat: 11, carbs: 3.5 },
    defaultGrams: 130,
    isDairy: true,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
  },
  {
    // Paneer made from skimmed (double-toned) milk, marinated in hung curd and
    // spices and grilled with capsicum and tomato: the lean paneer.
    name: "Skimmed-Milk Paneer Tikka (Grilled)",
    label: "Paneer Tikka",
    regions: ["north"],
    taste: "savory",
    meals: ["lunch", "dinner", "snack"],
    profile: { fiber: 0.8, sugar: 3.5, sodium: 380, satFat: 3.8, flavors: ["spicy", "sour"], textures: ["tender", "crispy"], gut: [], richIn: ["calcium", "b12", "zinc"] },
    category: "dairy",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "moderate",
    costPer100g: 45,
    macrosPer100g: { protein: 21, fat: 6.0, carbs: 5.0 },
    defaultGrams: 130,
    isDairy: true,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
    // Marinated in hung curd, no besan: fine on a vrat day.
    vrat: true,
  },
  {
    // Dahi from toned milk strained overnight (chakka): thick, high in protein,
    // live cultures intact.
    name: "Hung Curd (Low-Fat Chakka)",
    label: "Hung Curd",
    // Cheap, lean protein the engine kept reaching for at every meal; it
    // belongs at breakfast or as a snack, a bowl at a time.
    meals: ["breakfast", "snack"],
    profile: { fiber: 0, sugar: 4.0, sodium: 45, satFat: 0.8, flavors: ["sour"], textures: ["creamy"], gut: ["probiotic"], richIn: ["calcium", "b12"] },
    category: "dairy",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "budget",
    costPer100g: 16,
    macrosPer100g: { protein: 10, fat: 1.3, carbs: 4.0 },
    defaultGrams: 150,
    maxGrams: 200,
    isDairy: true,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
    vrat: true,
  },
  {
    name: "Palak Paneer (Spinach Cottage Cheese)",
    label: "Palak Paneer",
    regions: ["north"],
    taste: "savory",
    meals: ["lunch", "dinner"],
    profile: { fiber: 1.8, sugar: 2.0, sodium: 400, satFat: 5.5, flavors: ["umami", "bitter"], textures: ["creamy", "soft"], gut: [], richIn: ["calcium", "vitA", "vitK"] },
    category: "dairy",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "moderate",
    costPer100g: 28,
    macrosPer100g: { protein: 12, fat: 9, carbs: 4.5 },
    defaultGrams: 160,
    isDairy: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Fresh Homemade Dahi (Curd)",
    label: "Dahi",
    meals: ["breakfast", "lunch", "dinner", "snack"],
    profile: { fiber: 0, sugar: 4.7, sodium: 45, satFat: 1.9, flavors: ["sour"], textures: ["creamy"], gut: ["probiotic"], richIn: ["calcium"] },
    category: "dairy",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "budget",
    costPer100g: 7,
    macrosPer100g: { protein: 3.5, fat: 3.0, carbs: 4.7 },
    defaultGrams: 150,
    isDairy: true,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
    vrat: true,
  },
  {
    // Boiled with milk, cardamom and a teaspoon of sugar a cup; no ginger, so Jain-friendly.
    name: "Masala Chai (Less Sugar)",
    label: "Masala Chai",
    meals: ["snack"],
    profile: { fiber: 0, sugar: 5.2, sodium: 20, satFat: 0.5, flavors: ["sweet", "spicy"], textures: ["liquid"], gut: [], richIn: [] },
    category: "beverage",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "budget",
    costPer100g: 6,
    macrosPer100g: { protein: 1.4, fat: 0.8, carbs: 5.2 },
    defaultGrams: 150,
    isDairy: true,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "South Indian Filter Coffee",
    label: "Filter Coffee",
    regions: ["south"],
    meals: ["snack"],
    profile: { fiber: 0, sugar: 6.5, sodium: 35, satFat: 0.9, flavors: ["bitter", "sweet"], textures: ["liquid"], gut: [], richIn: [] },
    category: "beverage",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "budget",
    costPer100g: 10,
    macrosPer100g: { protein: 2.4, fat: 1.5, carbs: 6.5 },
    defaultGrams: 150,
    isDairy: true,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Spiced Chaas (Mint-Jeera Buttermilk)",
    label: "Chaas",
    taste: "savory",
    meals: ["lunch", "dinner", "snack"],
    profile: { fiber: 0, sugar: 3.5, sodium: 250, satFat: 0.6, flavors: ["sour", "salty", "fresh"], textures: ["liquid"], gut: ["probiotic"], richIn: [] },
    category: "dairy",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "budget",
    costPer100g: 5,
    macrosPer100g: { protein: 2.0, fat: 1.0, carbs: 3.5 },
    defaultGrams: 200,
    isDairy: true,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
    vrat: true,
  },

  // Animal Proteins (for "none", eggetarian, pescatarian, halal, kosher)
  {
    name: "Boiled Eggs (Desi / Farm)",
    label: "Boiled Eggs",
    meals: ["breakfast", "lunch", "snack"],
    profile: { fiber: 0, sugar: 1.1, sodium: 125, satFat: 3.3, flavors: ["umami"], textures: ["tender"], gut: [], richIn: ["b12"] },
    category: "protein",
    allergens: ["eggs"],
    dietary: ["none"],
    costTier: "budget",
    costPer100g: 15,
    macrosPer100g: { protein: 13, fat: 11, carbs: 1.1 },
    defaultGrams: 120,
    isEgg: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Masala Egg Bhurji",
    label: "Egg Bhurji",
    meals: ["breakfast", "lunch"],
    profile: { fiber: 0.5, sugar: 1.5, sodium: 350, satFat: 3.5, flavors: ["spicy", "salty"], textures: ["soft"], gut: [], richIn: ["b12"] },
    category: "protein",
    allergens: ["eggs"],
    dietary: ["none"],
    costTier: "budget",
    costPer100g: 16,
    macrosPer100g: { protein: 12, fat: 12, carbs: 2.5 },
    defaultGrams: 140,
    isEgg: true,
    isKosher: true,
    isHalal: true,
  },
  {
    // Egg whites scrambled with tomato, green chilli and coriander in half a
    // teaspoon of oil: the gym breakfast.
    name: "Egg White Bhurji (Anda Safedi)",
    label: "Egg White Bhurji",
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 0.6, sugar: 1.5, sodium: 330, satFat: 0.4, flavors: ["spicy", "salty"], textures: ["soft"], gut: [], richIn: [] },
    category: "protein",
    allergens: ["eggs"],
    dietary: ["none"],
    costTier: "budget",
    costPer100g: 20,
    macrosPer100g: { protein: 11, fat: 2.5, carbs: 2.5 },
    defaultGrams: 150,
    isEgg: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Homestyle Chicken Curry (Skinless Breast)",
    label: "Chicken Curry",
    meals: ["lunch", "dinner"],
    profile: { fiber: 0.8, sugar: 1.5, sodium: 400, satFat: 1.3, flavors: ["spicy", "umami"], textures: ["tender"], gut: [], richIn: [] },
    category: "protein",
    allergens: [],
    dietary: ["none"],
    costTier: "moderate",
    costPer100g: 26,
    macrosPer100g: { protein: 24, fat: 5, carbs: 2 },
    defaultGrams: 160,
    isMeat: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Tawa Grilled Chicken Tikka",
    label: "Chicken Tikka",
    meals: ["lunch", "dinner"],
    profile: { fiber: 0.5, sugar: 1.0, sodium: 450, satFat: 1.1, flavors: ["spicy", "sour"], textures: ["tender", "crispy"], gut: [], richIn: [] },
    category: "protein",
    allergens: [],
    dietary: ["none"],
    costTier: "moderate",
    costPer100g: 30,
    macrosPer100g: { protein: 29, fat: 4, carbs: 1 },
    defaultGrams: 150,
    isMeat: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Tawa Rohu / Surmai Fish Fillet",
    label: "Tawa Fish",
    regions: ["east", "west", "south"],
    meals: ["lunch", "dinner"],
    profile: { fiber: 0.3, sugar: 0.5, sodium: 400, satFat: 1.3, flavors: ["spicy", "salty"], textures: ["crispy", "tender"], gut: [], richIn: ["b12", "omega3"] },
    category: "protein",
    allergens: ["fish", "seafood"],
    dietary: ["none"],
    costTier: "premium",
    costPer100g: 45,
    macrosPer100g: { protein: 22, fat: 5, carbs: 0 },
    defaultGrams: 140,
    isFishOrSeafood: true,
    isKosher: true,
    isHalal: true,
  },

  // Vegetables (Sabzi & Salads)
  {
    name: "Kachumber Salad (Cucumber & Tomato with Lemon)",
    label: "Kachumber",
    seasons: ["summer", "monsoon"],
    meals: ["lunch", "dinner", "snack"],
    profile: { fiber: 1.2, sugar: 2.3, sodium: 150, satFat: 0, flavors: ["sour", "fresh"], textures: ["crunchy", "juicy"], gut: [], richIn: ["vitC"] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 5,
    macrosPer100g: { protein: 1.2, fat: 0.2, carbs: 3.8 },
    defaultGrams: 120,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Mixed Seasonal Sabzi (Bhindi / Gobhi / Beans)",
    label: "Mixed Sabzi",
    meals: ["lunch", "dinner"],
    profile: { fiber: 3.0, sugar: 2.5, sodium: 300, satFat: 0.4, flavors: ["spicy"], textures: ["tender"], gut: [], richIn: ["vitC"] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 6,
    macrosPer100g: { protein: 2.0, fat: 2.5, carbs: 6.0 },
    defaultGrams: 140,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Sautéed Palak (Spinach Saag)",
    label: "Palak Sabzi",
    regions: ["north"],
    seasons: ["winter"],
    meals: ["lunch", "dinner"],
    profile: { fiber: 2.4, sugar: 0.5, sodium: 250, satFat: 0.3, flavors: ["umami", "bitter"], textures: ["soft"], gut: [], richIn: ["vitA", "vitK", "folate", "iron"] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 7,
    macrosPer100g: { protein: 2.9, fat: 1.5, carbs: 3.6 },
    defaultGrams: 130,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Gajar Matar Sabzi (Carrots & Peas)",
    label: "Gajar Matar",
    regions: ["north"],
    seasons: ["winter"],
    meals: ["lunch", "dinner"],
    profile: { fiber: 3.5, sugar: 5.0, sodium: 300, satFat: 0.3, flavors: ["sweet", "spicy"], textures: ["tender"], gut: [], richIn: ["vitA"] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 6,
    macrosPer100g: { protein: 2.5, fat: 1.5, carbs: 9.0 },
    defaultGrams: 130,
    isRootVegetable: true, // Carrots
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Steamed Lauki / Tori Sabzi",
    label: "Lauki Sabzi",
    seasons: ["summer", "monsoon"],
    meals: ["lunch", "dinner"],
    profile: { fiber: 1.0, sugar: 2.0, sodium: 200, satFat: 0.2, flavors: ["fresh"], textures: ["soft"], gut: [], richIn: [] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 4,
    macrosPer100g: { protein: 1.0, fat: 0.8, carbs: 3.4 },
    defaultGrams: 140,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
    vrat: true,
  },

  // Fruits
  {
    name: "Fresh Banana (Kela)",
    label: "Banana",
    meals: ["breakfast", "snack"],
    profile: { fiber: 2.6, sugar: 12, sodium: 1, satFat: 0.1, flavors: ["sweet"], textures: ["soft"], gut: ["prebiotic"], richIn: ["potassium"] },
    category: "fruit",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 5,
    macrosPer100g: { protein: 1.1, fat: 0.3, carbs: 23 },
    defaultGrams: 110,
    isKosher: true,
    isHalal: true,
    vrat: true,
  },
  {
    name: "Fresh Papaya Cubes",
    label: "Papaya",
    seasons: ["summer", "monsoon"],
    meals: ["breakfast", "snack"],
    profile: { fiber: 1.7, sugar: 7.8, sodium: 8, satFat: 0, flavors: ["sweet"], textures: ["soft", "juicy"], gut: [], richIn: ["vitC", "vitA", "folate"] },
    category: "fruit",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 5,
    macrosPer100g: { protein: 0.6, fat: 0.1, carbs: 11 },
    defaultGrams: 130,
    isKosher: true,
    isHalal: true,
    vrat: true,
  },
  {
    name: "Fresh Mango Cubes (Aam)",
    label: "Mango",
    seasons: ["summer"],
    meals: ["breakfast", "snack"],
    profile: { fiber: 1.6, sugar: 13.7, sodium: 1, satFat: 0.1, flavors: ["sweet", "fresh"], textures: ["juicy", "soft"], gut: ["prebiotic"], richIn: ["vitC", "vitA"] },
    category: "fruit",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 5,
    macrosPer100g: { protein: 0.8, fat: 0.4, carbs: 15 },
    defaultGrams: 120,
    isKosher: true,
    isHalal: true,
    vrat: true,
  },
  {
    name: "Fresh Guava / Apple",
    label: "Guava",
    seasons: ["winter"],
    meals: ["breakfast", "snack"],
    profile: { fiber: 4.0, sugar: 9.5, sodium: 2, satFat: 0.1, flavors: ["sweet", "sour"], textures: ["crunchy"], gut: [], richIn: ["vitC"] },
    category: "fruit",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 10,
    macrosPer100g: { protein: 1.5, fat: 0.4, carbs: 14 },
    defaultGrams: 120,
    isKosher: true,
    isHalal: true,
    vrat: true,
  },
  {
    name: "Fresh Pomegranate Arils (Anar)",
    label: "Pomegranate",
    seasons: ["winter", "monsoon"],
    meals: ["breakfast", "snack"],
    profile: { fiber: 4.0, sugar: 13.7, sodium: 3, satFat: 0.1, flavors: ["sweet", "sour"], textures: ["crunchy", "juicy"], gut: [], richIn: ["vitK"] },
    category: "fruit",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "premium",
    costPer100g: 16,
    macrosPer100g: { protein: 1.7, fat: 1.2, carbs: 19 },
    defaultGrams: 100,
    isKosher: true,
    isHalal: true,
    vrat: true,
  },

  // Healthy Fats & Desi Superfoods
  {
    name: "Pure Desi Cow Ghee",
    label: "Ghee",
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 0, sugar: 0, sodium: 2, satFat: 62, flavors: ["nutty"], textures: [], gut: [], richIn: [] },
    category: "fat",
    allergens: ["dairy"],
    dietary: ["veg", "none"],
    costTier: "moderate",
    costPer100g: 65,
    macrosPer100g: { protein: 0, fat: 99.5, carbs: 0 },
    defaultGrams: 10,
    isDairy: true,
    isKosher: true,
    isHalal: true,
    vrat: true,
  },
  {
    name: "Roasted Makhana (Fox Nuts)",
    label: "Makhana",
    meals: ["snack"],
    profile: { fiber: 7.0, sugar: 0.5, sodium: 300, satFat: 0.1, flavors: ["nutty", "salty"], textures: ["crispy"], gut: [], richIn: ["magnesium"] },
    category: "fat",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 60,
    macrosPer100g: { protein: 9.7, fat: 0.5, carbs: 76 },
    defaultGrams: 25,
    isKosher: true,
    isHalal: true,
    vrat: true,
  },
  {
    name: "Roasted Bhuna Chana (Bengal Gram)",
    label: "Bhuna Chana",
    meals: ["snack"],
    profile: { fiber: 12.0, sugar: 8.0, sodium: 30, satFat: 0.6, flavors: ["nutty", "salty"], textures: ["crunchy"], gut: ["prebiotic"], richIn: ["iron", "folate"] },
    category: "fat",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 12,
    macrosPer100g: { protein: 19, fat: 5.5, carbs: 58 },
    defaultGrams: 30,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Roasted Soy Nuts (Masala)",
    label: "Roasted Soy Nuts",
    meals: ["snack"],
    profile: { fiber: 8.0, sugar: 3.0, sodium: 200, satFat: 3.1, flavors: ["nutty", "salty"], textures: ["crunchy"], gut: ["prebiotic"], richIn: ["iron", "magnesium", "folate", "potassium"] },
    category: "fat",
    allergens: ["soy"],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 40,
    macrosPer100g: { protein: 39, fat: 21, carbs: 30 },
    defaultGrams: 30,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Raw Badam & Akhrot (Almonds & Walnuts)",
    label: "Almonds & Walnuts",
    meals: ["breakfast", "snack"],
    profile: { fiber: 10.0, sugar: 3.5, sodium: 1, satFat: 4.9, flavors: ["nutty"], textures: ["crunchy"], gut: [], richIn: ["vitE", "magnesium", "omega3"] },
    category: "fat",
    allergens: ["nuts"],
    dietary: ["veg", "vegan", "none"],
    costTier: "premium",
    costPer100g: 100,
    macrosPer100g: { protein: 20, fat: 53, carbs: 18 },
    defaultGrams: 20,
    isKosher: true,
    isHalal: true,
    vrat: true,
  },
  {
    name: "Roasted Flax & Pumpkin Seeds",
    label: "Flax & Pumpkin Seeds",
    meals: ["breakfast", "snack"],
    profile: { fiber: 18.0, sugar: 1.5, sodium: 50, satFat: 5.6, flavors: ["nutty"], textures: ["crunchy"], gut: [], richIn: ["omega3", "magnesium", "zinc"] },
    category: "fat",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 35,
    macrosPer100g: { protein: 24, fat: 42, carbs: 25 },
    defaultGrams: 20,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Cold-Pressed Mustard Oil",
    label: "Mustard Oil",
    regions: ["north", "east"],
    taste: "savory",
    meals: ["lunch", "dinner"],
    profile: { fiber: 0, sugar: 0, sodium: 0, satFat: 12, flavors: ["spicy"], textures: [], gut: [], richIn: ["omega3"] },
    category: "fat",
    allergens: ["mustard"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 20,
    macrosPer100g: { protein: 0, fat: 100, carbs: 0 },
    defaultGrams: 12,
    isKosher: true,
    isHalal: true,
  },
  // The everyday cooking oil of Gujarat, Maharashtra, Andhra and Tamil Nadu (about ₹180/L).
  {
    name: "Groundnut Oil (Moongphali Tel)",
    label: "Groundnut Oil",
    regions: ["south", "west"],
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 0, sugar: 0, sodium: 0, satFat: 17, flavors: ["nutty"], textures: [], gut: [], richIn: ["vitE"] },
    category: "fat",
    allergens: ["peanuts"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 20,
    macrosPer100g: { protein: 0, fat: 100, carbs: 0 },
    defaultGrams: 10,
    isKosher: true,
    isHalal: true,
    vrat: true,
  },
  // Kerala and coastal Karnataka cook in it (about ₹250/L).
  {
    name: "Coconut Oil (Nariyal Tel)",
    label: "Coconut Oil",
    regions: ["south"],
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 0, sugar: 0, sodium: 0, satFat: 82, flavors: ["nutty", "sweet"], textures: [], gut: [], richIn: [] },
    category: "fat",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 27,
    macrosPer100g: { protein: 0, fat: 100, carbs: 0 },
    defaultGrams: 10,
    isKosher: true,
    isHalal: true,
  },
  // Sesame oil, the tempering oil of Tamil Nadu and Andhra (about ₹300/L).
  {
    name: "Gingelly Oil (Nallennai / Til Tel)",
    label: "Gingelly Oil",
    regions: ["south"],
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 0, sugar: 0, sodium: 0, satFat: 14, flavors: ["nutty"], textures: [], gut: [], richIn: ["vitE"] },
    category: "fat",
    allergens: ["sesame"],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 32,
    macrosPer100g: { protein: 0, fat: 100, carbs: 0 },
    defaultGrams: 10,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Kanji (Fermented Black Carrot Drink)",
    label: "Kanji",
    regions: ["north"],
    seasons: ["winter"],
    meals: ["lunch", "dinner", "snack"],
    profile: { fiber: 0.5, sugar: 2.0, sodium: 500, satFat: 0, flavors: ["sour", "salty", "spicy"], textures: ["liquid"], gut: ["probiotic"], richIn: [] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 6,
    macrosPer100g: { protein: 0.3, fat: 0.1, carbs: 3 },
    defaultGrams: 200,
    isRootVegetable: true,
    isKosher: true,
    isHalal: true,
  },
  // Regional staples: everyday food of one part of India (see `regions`).
  // South
  {
    name: "Steamed Idli",
    label: "Idli",
    taste: "savory",
    meals: ["breakfast", "dinner"],
    profile: { fiber: 2.0, sugar: 0.3, sodium: 200, satFat: 0.1, flavors: ["sour"], textures: ["soft"], gut: [], richIn: [] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 5,
    macrosPer100g: { protein: 5, fat: 0.4, carbs: 30 },
    defaultGrams: 160,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
    regions: ["south"],
  },
  {
    name: "Plain Dosa",
    label: "Dosa",
    taste: "savory",
    meals: ["breakfast", "dinner"],
    profile: { fiber: 1.8, sugar: 0.3, sodium: 220, satFat: 0.3, flavors: ["sour"], textures: ["crispy", "soft"], gut: [], richIn: [] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 7,
    macrosPer100g: { protein: 4.8, fat: 3.4, carbs: 31 },
    defaultGrams: 180,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
    regions: ["south"],
  },
  {
    name: "Sambar (Toor Dal & Vegetables)",
    label: "Sambar",
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 3.0, sugar: 1.5, sodium: 300, satFat: 0.2, flavors: ["sour", "spicy", "umami"], textures: ["liquid", "soft"], gut: ["prebiotic"], richIn: ["folate"] },
    category: "plant_protein",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 7,
    macrosPer100g: { protein: 3.2, fat: 1.4, carbs: 12 },
    defaultGrams: 200,
    isRootVegetable: true,
    isKosher: true,
    isHalal: true,
    regions: ["south"],
  },
  {
    name: "Rava Upma with Vegetables",
    label: "Upma",
    taste: "savory",
    meals: ["breakfast"],
    profile: { fiber: 1.4, sugar: 1.0, sodium: 250, satFat: 0.3, flavors: ["salty", "spicy"], textures: ["soft", "crumbly"], gut: [], richIn: [] },
    category: "grain",
    allergens: ["gluten", "wheat"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 5,
    macrosPer100g: { protein: 3.2, fat: 3.2, carbs: 18 },
    defaultGrams: 200,
    isRootVegetable: true,
    isKosher: true,
    isHalal: true,
    regions: ["south", "west"],
  },
  {
    name: "Curd Rice (Thayir Sadam)",
    label: "Curd Rice",
    taste: "savory",
    meals: ["lunch", "dinner"],
    profile: { fiber: 0.3, sugar: 2.0, sodium: 150, satFat: 1.1, flavors: ["sour"], textures: ["creamy", "soft"], gut: ["probiotic"], richIn: [] },
    category: "grain",
    allergens: ["lactose"],
    dietary: ["veg", "none"],
    costTier: "budget",
    costPer100g: 8,
    macrosPer100g: { protein: 2.9, fat: 2.0, carbs: 17 },
    defaultGrams: 200,
    isDairy: true,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
    regions: ["south"],
  },
  {
    name: "Beans Poriyal with Coconut",
    label: "Beans Poriyal",
    seasons: ["monsoon", "winter"],
    meals: ["lunch", "dinner"],
    profile: { fiber: 3.2, sugar: 1.5, sodium: 200, satFat: 2.2, flavors: ["nutty", "salty"], textures: ["crunchy", "tender"], gut: [], richIn: [] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 8,
    macrosPer100g: { protein: 2, fat: 4.2, carbs: 8.2 },
    defaultGrams: 150,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
    regions: ["south"],
  },
  {
    name: "Steamed White Rice (Sona Masoori)",
    label: "Rice",
    taste: "savory",
    meals: ["lunch", "dinner"],
    profile: { fiber: 0.4, sugar: 0.1, sodium: 1, satFat: 0.1, flavors: [], textures: ["soft"], gut: [], richIn: [] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 6,
    macrosPer100g: { protein: 2.7, fat: 0.3, carbs: 28 },
    defaultGrams: 160,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
    regions: ["south", "east"],
  },
  // West
  {
    name: "Khaman Dhokla",
    label: "Dhokla",
    taste: "savory",
    meals: ["breakfast"],
    profile: { fiber: 3.0, sugar: 2.5, sodium: 350, satFat: 0.5, flavors: ["sour", "spicy"], textures: ["soft"], gut: [], richIn: ["folate"] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 9,
    macrosPer100g: { protein: 7, fat: 4.6, carbs: 20 },
    defaultGrams: 150,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
    regions: ["west"],
  },
  {
    name: "Methi Thepla",
    label: "Thepla",
    seasons: ["winter"],
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 5.5, sugar: 0.8, sodium: 200, satFat: 0.7, flavors: ["bitter", "spicy"], textures: ["soft", "chewy"], gut: [], richIn: ["magnesium"] },
    category: "grain",
    allergens: ["gluten", "wheat"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 7,
    macrosPer100g: { protein: 7.3, fat: 6.5, carbs: 36 },
    defaultGrams: 120,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
    regions: ["west"],
  },
  {
    name: "Matki Usal (Sprouted Moth Beans)",
    label: "Matki Usal",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 4.0, sugar: 1.5, sodium: 300, satFat: 1.4, flavors: ["spicy", "sour"], textures: ["soft", "chewy"], gut: ["prebiotic"], richIn: ["folate"] },
    category: "plant_protein",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 10,
    macrosPer100g: { protein: 6.5, fat: 3.7, carbs: 18 },
    defaultGrams: 180,
    isRootVegetable: true,
    isKosher: true,
    isHalal: true,
    regions: ["west"],
  },
  // East
  {
    name: "Macher Jhol (Bengali Fish Curry)",
    label: "Macher Jhol",
    meals: ["lunch", "dinner"],
    profile: { fiber: 0.5, sugar: 1.0, sodium: 300, satFat: 1.3, flavors: ["spicy", "umami"], textures: ["liquid", "tender"], gut: [], richIn: ["b12"] },
    category: "protein",
    allergens: ["fish", "seafood"],
    dietary: ["none"],
    costTier: "moderate",
    costPer100g: 25,
    macrosPer100g: { protein: 12.9, fat: 7, carbs: 3.3 },
    defaultGrams: 180,
    isFishOrSeafood: true,
    isRootVegetable: true,
    isKosher: true,
    isHalal: true,
    regions: ["east"],
  },
  {
    name: "Cholar Dal (Bengal Gram)",
    label: "Cholar Dal",
    taste: "savory",
    meals: ["lunch", "dinner"],
    profile: { fiber: 5.5, sugar: 2.0, sodium: 300, satFat: 0.9, flavors: ["sweet", "spicy"], textures: ["soft", "creamy"], gut: ["prebiotic"], richIn: ["folate"] },
    category: "plant_protein",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 10,
    macrosPer100g: { protein: 6.4, fat: 4.6, carbs: 20.8 },
    defaultGrams: 180,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
    regions: ["east"],
  },

  // No-stove kitchens (kettle + fridge, hostel rooms): nothing below needs a
  // flame. Without these a kettle-only plan had no breakfast and missed its
  // protein (ISS-028).
  {
    // Rolled oats soaked overnight in toned milk in the fridge.
    name: "Overnight Oats Soaked in Milk",
    label: "Overnight Oats",
    taste: "sweet",
    meals: ["breakfast"],
    profile: { fiber: 2.6, sugar: 3.6, sodium: 35, satFat: 1.3, flavors: ["sweet", "nutty"], textures: ["creamy", "soft"], gut: ["prebiotic"], richIn: ["magnesium", "calcium"] },
    category: "grain",
    allergens: ["gluten", "lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "budget",
    costPer100g: 10,
    macrosPer100g: { protein: 6.8, fat: 3.3, carbs: 20.2 },
    defaultGrams: 200,
    maxGrams: 300,
    isDairy: true,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
    noStoveOnly: true,
  },
  {
    // Poha rinsed and softened in water, then mixed with curd: no cooking.
    name: "Dahi Poha (Soaked Flattened Rice with Curd)",
    label: "Dahi Poha",
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 0.8, sugar: 3.4, sodium: 150, satFat: 1.5, flavors: ["sour", "salty"], textures: ["soft", "creamy"], gut: ["probiotic"], richIn: ["iron", "calcium"] },
    category: "grain",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "budget",
    costPer100g: 8,
    macrosPer100g: { protein: 4.4, fat: 2.5, carbs: 25 },
    defaultGrams: 200,
    isDairy: true,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
    noStoveOnly: true,
  },
  {
    name: "Whole Wheat Atta Bread",
    label: "Atta Bread",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 6.0, sugar: 4.4, sodium: 450, satFat: 0.7, flavors: ["nutty"], textures: ["soft"], gut: ["prebiotic"], richIn: ["magnesium", "iron"] },
    category: "grain",
    allergens: ["gluten", "wheat"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 11,
    macrosPer100g: { protein: 12.5, fat: 3.5, carbs: 42.7 },
    defaultGrams: 70,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
    noStoveOnly: true,
  },
  {
    // Bought fresh, eaten in cubes with salt, pepper and chaat masala.
    name: "Fresh Paneer Cubes",
    label: "Paneer",
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner", "snack"],
    profile: { fiber: 0, sugar: 2.5, sodium: 40, satFat: 14.5, flavors: ["salty"], textures: ["soft", "creamy"], gut: [], richIn: ["calcium"] },
    category: "dairy",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "moderate",
    costPer100g: 45,
    macrosPer100g: { protein: 20.4, fat: 24.3, carbs: 2.5 },
    defaultGrams: 80,
    maxGrams: 150,
    isDairy: true,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
    noStoveOnly: true,
    vrat: true,
  },
  {
    // Packet toned milk, drunk cold or warmed in the kettle's water.
    name: "Toned Milk (Glass)",
    label: "Milk",
    meals: ["breakfast", "snack"],
    profile: { fiber: 0, sugar: 5.1, sodium: 47, satFat: 1.3, flavors: ["sweet"], textures: ["liquid"], gut: [], richIn: ["calcium", "b12"] },
    category: "dairy",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "budget",
    costPer100g: 6,
    macrosPer100g: { protein: 3.3, fat: 2.0, carbs: 4.8 },
    defaultGrams: 200,
    maxGrams: 300,
    isDairy: true,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
    noStoveOnly: true,
    vrat: true,
  },
  {
    // Bought roasted.
    name: "Bhuna Moongphali (Roasted Peanuts)",
    label: "Roasted Peanuts",
    meals: ["snack"],
    profile: { fiber: 8.4, sugar: 4.9, sodium: 6, satFat: 6.9, flavors: ["nutty", "salty"], textures: ["crunchy"], gut: [], richIn: ["magnesium", "folate"] },
    category: "fat",
    allergens: ["peanuts", "nuts"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 16,
    macrosPer100g: { protein: 24.4, fat: 49.7, carbs: 21.3 },
    defaultGrams: 30,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
    noStoveOnly: true,
    vrat: true,
  },
  {
    // Bihar's sattu (roasted gram flour) stirred into cold milk.
    name: "Sattu Shake (Roasted Gram with Milk)",
    label: "Sattu Shake",
    regions: ["east", "north"],
    taste: "sweet",
    meals: ["breakfast", "snack"],
    profile: { fiber: 1.4, sugar: 5.0, sodium: 45, satFat: 1.2, flavors: ["nutty", "sweet"], textures: ["liquid", "creamy"], gut: ["prebiotic"], richIn: ["calcium", "folate", "iron"] },
    category: "dairy",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "budget",
    costPer100g: 9,
    macrosPer100g: { protein: 5.6, fat: 2.5, carbs: 12.4 },
    defaultGrams: 250,
    maxGrams: 300,
    isDairy: true,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
    noStoveOnly: true,
  },
  {
    // Soya chunks soaked 10 minutes in water from the kettle, squeezed, and
    // tossed with onion, tomato, cucumber and lemon: a hostel room's densest
    // protein without a stove.
    name: "Soya Chunks Chaat (Kettle-Soaked)",
    label: "Soya Chunks Chaat",
    taste: "savory",
    meals: ["lunch", "dinner", "snack"],
    profile: { fiber: 4.0, sugar: 3.0, sodium: 180, satFat: 0.1, flavors: ["sour", "spicy", "fresh"], textures: ["chewy", "crunchy"], gut: ["prebiotic"], richIn: ["iron", "folate"] },
    category: "plant_protein",
    allergens: ["soy"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 9,
    macrosPer100g: { protein: 15, fat: 1.0, carbs: 13 },
    defaultGrams: 150,
    maxGrams: 250,
    isRootVegetable: true,
    isKosher: true,
    isHalal: true,
    noStoveOnly: true,
  },
  {
    // Kala chana soaked overnight and sprouted, tossed with onion, tomato and lemon.
    name: "Sprouted Kala Chana Chaat",
    label: "Kala Chana Chaat",
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner", "snack"],
    profile: { fiber: 6.0, sugar: 3.5, sodium: 200, satFat: 0.2, flavors: ["sour", "spicy", "fresh"], textures: ["crunchy", "chewy"], gut: ["prebiotic"], richIn: ["folate", "iron"] },
    category: "plant_protein",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 8,
    macrosPer100g: { protein: 7.0, fat: 2.0, carbs: 22 },
    defaultGrams: 180,
    isRootVegetable: true,
    isKosher: true,
    isHalal: true,
    noStoveOnly: true,
  },

  // Vrat (fast-day) staples (ISS-032): sabudana, kuttu and rajgira stand in for
  // grains; potato for onion-garlic sabzi. Sendha namak, ghee or groundnut oil.
  {
    name: "Sabudana Khichdi (Vrat)",
    label: "Sabudana Khichdi",
    regions: ["west", "north"],
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 1.2, sugar: 0.8, sodium: 250, satFat: 2.8, flavors: ["salty", "nutty"], textures: ["chewy", "soft"], gut: [], richIn: [] },
    category: "grain",
    allergens: ["peanuts", "nuts", "lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "budget",
    costPer100g: 12,
    macrosPer100g: { protein: 2.9, fat: 9.3, carbs: 40 },
    defaultGrams: 150,
    maxGrams: 250,
    isDairy: true,
    isRootVegetable: true,
    isKosher: true,
    isHalal: true,
    vrat: true,
    vratOnly: true,
  },
  {
    name: "Kuttu Atta Roti (Buckwheat, Vrat)",
    label: "Kuttu Roti",
    regions: ["north"],
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 5.0, sugar: 0.5, sodium: 150, satFat: 1.9, flavors: ["nutty"], textures: ["soft", "chewy"], gut: [], richIn: ["magnesium", "iron"] },
    category: "grain",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "budget",
    costPer100g: 14,
    macrosPer100g: { protein: 6.7, fat: 4.6, carbs: 40 },
    defaultGrams: 90,
    isDairy: true,
    isRootVegetable: true,
    isKosher: true,
    isHalal: true,
    vrat: true,
    vratOnly: true,
  },
  {
    name: "Rajgira Roti (Amaranth, Vrat)",
    label: "Rajgira Roti",
    regions: ["west", "north"],
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 3.6, sugar: 0.8, sodium: 150, satFat: 2.2, flavors: ["nutty"], textures: ["soft"], gut: [], richIn: ["iron", "magnesium", "calcium"] },
    category: "grain",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "budget",
    costPer100g: 16,
    macrosPer100g: { protein: 7.2, fat: 6.4, carbs: 36 },
    defaultGrams: 90,
    isDairy: true,
    isRootVegetable: true,
    isKosher: true,
    isHalal: true,
    vrat: true,
    vratOnly: true,
  },
  {
    // Paneer bhurji without onion or capsicum: tomato, jeera, green chilli, sendha namak.
    name: "Vrat Paneer Bhurji (No Onion)",
    label: "Vrat Paneer Bhurji",
    taste: "savory",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 0.3, sugar: 2.5, sodium: 300, satFat: 6.8, flavors: ["salty", "spicy"], textures: ["crumbly", "soft"], gut: [], richIn: ["calcium"] },
    category: "dairy",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "moderate",
    costPer100g: 38,
    macrosPer100g: { protein: 19, fat: 11.5, carbs: 3 },
    defaultGrams: 130,
    isDairy: true,
    isRootVegetable: false,
    isKosher: true,
    isHalal: true,
    vrat: true,
    vratOnly: true,
  },
  {
    name: "Vrat Aloo Jeera (Sendha Namak)",
    label: "Vrat Aloo",
    taste: "savory",
    meals: ["lunch", "dinner"],
    profile: { fiber: 1.8, sugar: 0.8, sodium: 250, satFat: 2.4, flavors: ["salty", "spicy"], textures: ["soft"], gut: [], richIn: ["potassium"] },
    category: "veg",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "budget",
    costPer100g: 5,
    macrosPer100g: { protein: 1.6, fat: 4.1, carbs: 19 },
    defaultGrams: 120,
    maxGrams: 200,
    isDairy: true,
    isRootVegetable: true,
    isKosher: true,
    isHalal: true,
    vrat: true,
    vratOnly: true,
  },
];

// ---------------------------------------------------------------------------
// 6. GLOBAL / WESTERN FOOD DATABASE (USD Pricing & International Staples)
// ---------------------------------------------------------------------------
export const GLOBAL_FOOD_DATABASE: FoodTemplate[] = [
  // Proteins (Animal)
  {
    name: "Grilled Chicken Breast",
    label: "Grilled Chicken",
    meals: ["lunch", "dinner"],
    profile: { fiber: 0, sugar: 0, sodium: 75, satFat: 1.0, flavors: ["umami"], textures: ["tender", "juicy"], gut: [], richIn: [] },
    category: "protein",
    allergens: [],
    dietary: ["none"],
    costTier: "moderate",
    costPer100g: 0.85,
    macrosPer100g: { protein: 31, fat: 3.6, carbs: 0 },
    defaultGrams: 160,
    isMeat: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Baked Atlantic Salmon",
    label: "Baked Salmon",
    meals: ["lunch", "dinner"],
    profile: { fiber: 0, sugar: 0, sodium: 60, satFat: 2.5, flavors: ["umami"], textures: ["tender"], gut: [], richIn: ["omega3", "b12", "vitD"] },
    category: "protein",
    allergens: ["fish", "seafood"],
    dietary: ["none"],
    costTier: "premium",
    costPer100g: 1.75,
    macrosPer100g: { protein: 25, fat: 13, carbs: 0 },
    defaultGrams: 150,
    isFishOrSeafood: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Boiled / Poached Eggs",
    label: "Poached Eggs",
    meals: ["breakfast", "lunch", "snack"],
    profile: { fiber: 0, sugar: 1.1, sodium: 125, satFat: 3.3, flavors: ["umami"], textures: ["soft"], gut: [], richIn: ["b12"] },
    category: "protein",
    allergens: ["eggs"],
    dietary: ["none"],
    costTier: "budget",
    costPer100g: 0.45,
    macrosPer100g: { protein: 13, fat: 11, carbs: 1.1 },
    defaultGrams: 120,
    isEgg: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Canned Light Tuna in Water",
    label: "Tuna",
    meals: ["lunch", "dinner"],
    profile: { fiber: 0, sugar: 0, sodium: 250, satFat: 0.3, flavors: ["salty", "umami"], textures: ["tender"], gut: [], richIn: ["b12"] },
    category: "protein",
    allergens: ["fish", "seafood"],
    dietary: ["none"],
    costTier: "budget",
    costPer100g: 0.65,
    macrosPer100g: { protein: 26, fat: 1, carbs: 0 },
    defaultGrams: 130,
    isFishOrSeafood: true,
    isKosher: true,
    isHalal: true,
  },

  // Plant Proteins
  {
    name: "Firm Tofu (Pan-seared)",
    label: "Pan-Seared Tofu",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 2.3, sugar: 0.7, sodium: 50, satFat: 1.3, flavors: ["umami"], textures: ["crispy", "tender"], gut: [], richIn: ["calcium", "iron"] },
    category: "plant_protein",
    allergens: ["soy"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.55,
    macrosPer100g: { protein: 17, fat: 8.5, carbs: 2.8 },
    defaultGrams: 160,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Cooked Yellow / Red Lentils",
    label: "Lentils",
    meals: ["lunch", "dinner"],
    profile: { fiber: 7.9, sugar: 1.8, sodium: 2, satFat: 0.1, flavors: ["umami"], textures: ["soft"], gut: ["prebiotic"], richIn: ["folate", "iron", "potassium"] },
    category: "plant_protein",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.25,
    macrosPer100g: { protein: 9, fat: 0.4, carbs: 20 },
    defaultGrams: 180,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Cooked Chickpeas (Garbanzo)",
    label: "Chickpeas",
    meals: ["lunch", "dinner"],
    profile: { fiber: 7.6, sugar: 4.8, sodium: 7, satFat: 0.3, flavors: ["nutty"], textures: ["soft"], gut: ["prebiotic"], richIn: ["folate", "iron"] },
    category: "plant_protein",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.3,
    macrosPer100g: { protein: 8.9, fat: 2.6, carbs: 27 },
    defaultGrams: 150,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Tempeh (Steamed & Lightly Seasoned)",
    label: "Tempeh",
    meals: ["lunch", "dinner"],
    profile: { fiber: 5.0, sugar: 0, sodium: 150, satFat: 2.2, flavors: ["nutty", "umami"], textures: ["chewy"], gut: ["prebiotic"], richIn: ["magnesium", "iron"] },
    category: "plant_protein",
    allergens: ["soy"],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 0.95,
    macrosPer100g: { protein: 19, fat: 11, carbs: 9 },
    defaultGrams: 130,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Low-Fat Cottage Cheese",
    label: "Cottage Cheese",
    meals: ["breakfast", "lunch", "snack"],
    profile: { fiber: 0, sugar: 2.7, sodium: 400, satFat: 7.0, flavors: ["salty"], textures: ["creamy"], gut: [], richIn: ["b12"] },
    category: "dairy",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "moderate",
    costPer100g: 0.8,
    macrosPer100g: { protein: 18, fat: 12, carbs: 3.5 },
    defaultGrams: 120,
    isDairy: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Plain Greek Yogurt (0% Fat)",
    label: "Greek Yogurt",
    taste: "sweet",
    meals: ["breakfast", "snack"],
    profile: { fiber: 0, sugar: 3.2, sodium: 36, satFat: 0.1, flavors: ["sour"], textures: ["creamy"], gut: ["probiotic"], richIn: ["calcium", "b12"] },
    category: "dairy",
    allergens: ["lactose", "dairy"],
    dietary: ["veg", "none"],
    costTier: "moderate",
    costPer100g: 0.7,
    macrosPer100g: { protein: 10, fat: 0.4, carbs: 3.6 },
    defaultGrams: 180,
    isDairy: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Fortified Soy / Almond Milk",
    label: "Soy Milk",
    taste: "sweet",
    meals: ["breakfast", "snack"],
    profile: { fiber: 0.6, sugar: 1.0, sodium: 70, satFat: 0.2, flavors: ["sweet", "nutty"], textures: ["liquid", "creamy"], gut: [], richIn: ["calcium", "vitD", "b12"] },
    category: "dairy",
    allergens: ["soy", "nuts"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.22,
    macrosPer100g: { protein: 3.3, fat: 1.8, carbs: 2.5 },
    defaultGrams: 200,
    isKosher: true,
    isHalal: true,
  },

  // Grains & Carbs
  {
    name: "Rolled Oats (Gluten-Free)",
    label: "Oats",
    meals: ["breakfast"],
    profile: { fiber: 10.0, sugar: 1.0, sodium: 2, satFat: 1.2, flavors: ["nutty"], textures: ["creamy", "soft"], gut: ["prebiotic"], richIn: ["magnesium", "iron"] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.35,
    macrosPer100g: { protein: 13, fat: 6.5, carbs: 68 },
    defaultGrams: 60,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Steamed Brown Jasmine Rice",
    label: "Brown Rice",
    taste: "savory",
    meals: ["lunch", "dinner"],
    profile: { fiber: 1.8, sugar: 0.3, sodium: 5, satFat: 0.2, flavors: [], textures: ["chewy", "soft"], gut: [], richIn: ["magnesium"] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.2,
    macrosPer100g: { protein: 2.6, fat: 0.9, carbs: 23 },
    defaultGrams: 160,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Cooked Quinoa",
    label: "Quinoa",
    meals: ["lunch", "dinner"],
    profile: { fiber: 2.8, sugar: 0.9, sodium: 7, satFat: 0.2, flavors: ["nutty"], textures: ["chewy"], gut: [], richIn: ["magnesium"] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "premium",
    costPer100g: 0.8,
    macrosPer100g: { protein: 4.4, fat: 1.9, carbs: 21 },
    defaultGrams: 150,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Baked Sweet Potato",
    label: "Sweet Potato",
    meals: ["lunch", "dinner"],
    profile: { fiber: 3.3, sugar: 6.5, sodium: 36, satFat: 0, flavors: ["sweet"], textures: ["soft"], gut: [], richIn: ["vitA", "potassium"] },
    category: "grain",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.25,
    macrosPer100g: { protein: 1.6, fat: 0.1, carbs: 20 },
    defaultGrams: 160,
    isRootVegetable: true,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Whole Grain Sourdough Toast",
    label: "Sourdough Toast",
    meals: ["breakfast", "lunch"],
    profile: { fiber: 6.0, sugar: 3.0, sodium: 450, satFat: 0.3, flavors: ["sour"], textures: ["crispy"], gut: [], richIn: ["magnesium"] },
    category: "grain",
    allergens: ["gluten", "wheat"],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 0.5,
    macrosPer100g: { protein: 9, fat: 1.5, carbs: 49 },
    defaultGrams: 70,
    isKosher: true,
    isHalal: true,
  },

  // Vegetables
  {
    name: "Steamed Fresh Broccoli",
    label: "Broccoli",
    meals: ["lunch", "dinner"],
    profile: { fiber: 3.3, sugar: 1.4, sodium: 41, satFat: 0, flavors: ["bitter", "fresh"], textures: ["crunchy"], gut: [], richIn: ["vitC", "vitK", "folate"] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.35,
    macrosPer100g: { protein: 2.8, fat: 0.4, carbs: 6.6 },
    defaultGrams: 120,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Sautéed Baby Spinach",
    label: "Spinach",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 2.4, sugar: 0.4, sodium: 120, satFat: 0.1, flavors: ["bitter", "umami"], textures: ["soft"], gut: [], richIn: ["iron", "vitA", "vitK", "folate"] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.4,
    macrosPer100g: { protein: 2.9, fat: 0.4, carbs: 3.6 },
    defaultGrams: 100,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Mixed Salad Greens (Cucumber & Tomato)",
    label: "Side Salad",
    meals: ["lunch", "dinner"],
    profile: { fiber: 1.5, sugar: 2.0, sodium: 10, satFat: 0, flavors: ["fresh"], textures: ["crunchy", "juicy"], gut: [], richIn: ["vitK"] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.45,
    macrosPer100g: { protein: 1.4, fat: 0.2, carbs: 3.8 },
    defaultGrams: 120,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Roasted Asparagus Spears",
    label: "Asparagus",
    meals: ["lunch", "dinner"],
    profile: { fiber: 2.1, sugar: 1.3, sodium: 100, satFat: 0, flavors: ["bitter", "fresh"], textures: ["crunchy", "tender"], gut: ["prebiotic"], richIn: ["folate", "vitK"] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "premium",
    costPer100g: 0.95,
    macrosPer100g: { protein: 2.2, fat: 0.1, carbs: 3.9 },
    defaultGrams: 100,
    isKosher: true,
    isHalal: true,
  },

  // Fruits
  {
    name: "Fresh Banana",
    label: "Banana",
    meals: ["breakfast", "snack"],
    profile: { fiber: 2.6, sugar: 12, sodium: 1, satFat: 0.1, flavors: ["sweet"], textures: ["soft"], gut: ["prebiotic"], richIn: ["potassium"] },
    category: "fruit",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.2,
    macrosPer100g: { protein: 1.1, fat: 0.3, carbs: 23 },
    defaultGrams: 110,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Mixed Blueberries & Raspberries",
    label: "Berries",
    meals: ["breakfast", "snack"],
    profile: { fiber: 5.0, sugar: 8.0, sodium: 1, satFat: 0, flavors: ["sweet", "sour"], textures: ["juicy"], gut: [], richIn: ["vitC"] },
    category: "fruit",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "premium",
    costPer100g: 1.2,
    macrosPer100g: { protein: 0.7, fat: 0.3, carbs: 14 },
    defaultGrams: 90,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Crisp Red Apple",
    label: "Apple",
    meals: ["breakfast", "snack"],
    profile: { fiber: 2.4, sugar: 10.4, sodium: 1, satFat: 0, flavors: ["sweet", "sour"], textures: ["crunchy", "juicy"], gut: [], richIn: [] },
    category: "fruit",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.3,
    macrosPer100g: { protein: 0.3, fat: 0.2, carbs: 14 },
    defaultGrams: 130,
    isKosher: true,
    isHalal: true,
  },

  // Healthy Fats
  {
    name: "Extra Virgin Olive Oil",
    label: "Olive Oil",
    meals: ["lunch", "dinner"],
    profile: { fiber: 0, sugar: 0, sodium: 2, satFat: 14, flavors: ["fresh", "bitter"], textures: [], gut: [], richIn: ["vitE"] },
    category: "fat",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 1.2,
    macrosPer100g: { protein: 0, fat: 100, carbs: 0 },
    defaultGrams: 12,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Hass Avocado Slices",
    label: "Avocado",
    meals: ["breakfast", "lunch", "dinner"],
    profile: { fiber: 6.7, sugar: 0.7, sodium: 7, satFat: 2.1, flavors: ["nutty"], textures: ["creamy"], gut: [], richIn: ["potassium", "folate", "vitE", "vitK"] },
    category: "fat",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "premium",
    costPer100g: 1.1,
    macrosPer100g: { protein: 2, fat: 15, carbs: 9 },
    defaultGrams: 60,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Chia & Flaxseed Mix",
    label: "Chia & Flax",
    meals: ["breakfast", "snack"],
    profile: { fiber: 34.0, sugar: 0.5, sodium: 20, satFat: 3.4, flavors: ["nutty"], textures: ["crunchy"], gut: ["prebiotic"], richIn: ["omega3", "magnesium", "calcium"] },
    category: "fat",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.7,
    macrosPer100g: { protein: 18, fat: 34, carbs: 38 },
    defaultGrams: 18,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Natural Peanut Butter",
    label: "Peanut Butter",
    taste: "sweet",
    meals: ["breakfast", "snack"],
    profile: { fiber: 6.0, sugar: 6.0, sodium: 150, satFat: 7.0, flavors: ["nutty", "salty"], textures: ["creamy"], gut: [], richIn: ["vitE", "magnesium"] },
    category: "fat",
    allergens: ["nuts", "peanuts"],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.45,
    macrosPer100g: { protein: 25, fat: 50, carbs: 20 },
    defaultGrams: 28,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Raw Almonds & Walnuts",
    label: "Almonds & Walnuts",
    meals: ["breakfast", "snack"],
    profile: { fiber: 10.0, sugar: 3.5, sodium: 1, satFat: 4.9, flavors: ["nutty"], textures: ["crunchy"], gut: [], richIn: ["vitE", "magnesium", "omega3"] },
    category: "fat",
    allergens: ["nuts"],
    dietary: ["veg", "vegan", "none"],
    costTier: "premium",
    costPer100g: 1.4,
    macrosPer100g: { protein: 20, fat: 55, carbs: 18 },
    defaultGrams: 25,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Roasted Pumpkin Seeds",
    label: "Pumpkin Seeds",
    meals: ["breakfast", "snack"],
    profile: { fiber: 6.0, sugar: 1.4, sodium: 250, satFat: 8.7, flavors: ["nutty"], textures: ["crunchy"], gut: [], richIn: ["magnesium", "zinc", "iron"] },
    category: "fat",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.65,
    macrosPer100g: { protein: 30, fat: 49, carbs: 10 },
    defaultGrams: 25,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Raw Sauerkraut (Live Cultures)",
    label: "Sauerkraut",
    meals: ["lunch", "dinner"],
    profile: { fiber: 2.9, sugar: 1.8, sodium: 650, satFat: 0, flavors: ["sour", "salty"], textures: ["crunchy"], gut: ["probiotic"], richIn: ["vitC", "vitK"] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 0.4,
    macrosPer100g: { protein: 0.9, fat: 0.1, carbs: 4.3 },
    defaultGrams: 60,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Plain Soy Yogurt (Live Cultures)",
    label: "Soy Yogurt",
    taste: "sweet",
    meals: ["breakfast", "snack"],
    profile: { fiber: 0.5, sugar: 1.0, sodium: 15, satFat: 0.3, flavors: ["sour"], textures: ["creamy"], gut: ["probiotic"], richIn: ["calcium"] },
    category: "dairy",
    allergens: ["soy"],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 0.5,
    macrosPer100g: { protein: 4, fat: 2.2, carbs: 4.5 },
    defaultGrams: 170,
    isKosher: true,
    isHalal: true,
  },
];

// ---------------------------------------------------------------------------
// Helper Functions for Culinary & Religious Dietary Filtering
// ---------------------------------------------------------------------------
/**
 * Resolves the food database and culinary id based on preference and country.
 */
export function getFoodDatabaseForCulinary(
  culinaryPreference?: CulinaryPreference,
  countryCode?: string
): {
  database: FoodTemplate[];
  resolvedCulinary: "east_asian" | "mediterranean" | "latin_american" | "middle_eastern" | "indian" | "global";
} {
  const resolvedCulinary =
    !culinaryPreference || culinaryPreference === "auto"
      ? getDefaultCulinaryPreference(countryCode)
      : culinaryPreference;

  switch (resolvedCulinary) {
    case "east_asian":
      return { database: EAST_ASIAN_FOOD_DATABASE, resolvedCulinary };
    case "mediterranean":
      return { database: MEDITERRANEAN_FOOD_DATABASE, resolvedCulinary };
    case "latin_american":
      return { database: LATIN_AMERICAN_FOOD_DATABASE, resolvedCulinary };
    case "middle_eastern":
      return { database: MIDDLE_EASTERN_FOOD_DATABASE, resolvedCulinary };
    case "indian":
      return { database: INDIAN_FOOD_DATABASE, resolvedCulinary };
    case "global":
    default:
      return { database: GLOBAL_FOOD_DATABASE, resolvedCulinary: "global" };
  }
}

/**
 * Validates whether a food template meets religious, cultural, and allergy requirements.
 */
export function isFoodAllowed(
  food: FoodTemplate,
  dietaryPreference: DietaryPreference,
  allergies: string[]
): boolean {
  // Normalize dietary preference string
  const pref =
    dietaryPreference === "veg" ? "vegetarian" : dietaryPreference;

  // 1. Dietary Preference Check
  if (pref === "vegan") {
    // 100% plant-based: no meat, fish, eggs, dairy
    if (!food.dietary.includes("vegan") || food.isDairy || food.isEgg || food.isMeat || food.isFishOrSeafood) {
      return false;
    }
  } else if (pref === "vegetarian") {
    // Lacto-vegetarian: plants + dairy allowed, no meat, fish, or eggs
    if (!food.dietary.includes("veg") || food.isEgg || food.isMeat || food.isFishOrSeafood) {
      return false;
    }
  } else if (pref === "eggetarian") {
    // Vegetarian + whole eggs / egg whites allowed. No meat or seafood.
    const isVegAllowed = food.dietary.includes("veg");
    const isEggAllowed = food.isEgg === true || food.allergens.includes("eggs");
    if (!isVegAllowed && !isEggAllowed) {
      return false;
    }
    if (food.isMeat || food.isFishOrSeafood) {
      return false;
    }
  } else if (pref === "jain") {
    // Lacto-vegetarian with complete exclusion of root vegetables (potatoes, onions, garlic, carrots, radishes)
    if (!food.dietary.includes("veg") || food.isEgg || food.isMeat || food.isFishOrSeafood) {
      return false;
    }
    if (food.isRootVegetable === true) {
      return false;
    }
  } else if (pref === "pescatarian") {
    // Plant-based and vegetarian foods plus fish and seafood. No poultry or red meat.
    const isVegAllowed = food.dietary.includes("veg");
    const isEggAllowed = food.isEgg === true || food.allergens.includes("eggs");
    const isFishAllowed = food.isFishOrSeafood === true;
    if (!isVegAllowed && !isEggAllowed && !isFishAllowed) {
      return false;
    }
    if (food.isMeat) {
      return false;
    }
  } else if (pref === "no_beef") {
    // Everything except beef, veal and other cow or buffalo meat: how most
    // non-vegetarian Indians eat, and what non-veg means in India.
    const nameLower = food.name.toLowerCase();
    if (food.isBeef || /\b(beef|veal|brisket|carabeef)\b/.test(nameLower)) {
      return false;
    }
    // Only meat: "Cow Ghee" and buffalo milk are fine.
    if (food.isMeat && /\b(cow|ox|oxtail|buffalo|bison)\b/.test(nameLower)) {
      return false;
    }
  } else if (pref === "halal") {
    // Strict exclusion of pork, lard, gelatin, and alcohol-derived ingredients
    if (food.isPork) {
      return false;
    }
    const nameLower = food.name.toLowerCase();
    if (
      nameLower.includes("pork") ||
      nameLower.includes("bacon") ||
      nameLower.includes("ham") ||
      nameLower.includes("lard") ||
      nameLower.includes("gelatin") ||
      nameLower.includes("alcohol") ||
      nameLower.includes("wine") ||
      nameLower.includes("beer")
    ) {
      return false;
    }
  } else if (pref === "kosher") {
    // Strict exclusion of pork, shellfish, and non-kosher seafood
    if (food.isPork) {
      return false;
    }
    if (food.allergens.includes("shellfish")) {
      return false;
    }
    const nameLower = food.name.toLowerCase();
    if (
      nameLower.includes("pork") ||
      nameLower.includes("shellfish") ||
      nameLower.includes("shrimp") ||
      nameLower.includes("crab") ||
      nameLower.includes("lobster") ||
      nameLower.includes("clam") ||
      nameLower.includes("oyster") ||
      nameLower.includes("mussel") ||
      nameLower.includes("squid") ||
      nameLower.includes("octopus")
    ) {
      return false;
    }
  }

  // 2. Allergen Exclusion Checks
  const lowerAllergies = allergies.map((a) => a.toLowerCase().trim());
  for (const allergy of lowerAllergies) {
    if (!allergy || allergy === "none") continue;

    // Lactose & Dairy
    if (
      (allergy.includes("lactose") || allergy.includes("dairy")) &&
      (food.allergens.some((a) => a === "lactose" || a === "dairy") || food.isDairy)
    ) {
      return false;
    }

    // Gluten & Wheat
    if (
      (allergy.includes("gluten") || allergy.includes("wheat")) &&
      food.allergens.some((a) => a === "gluten" || a === "wheat")
    ) {
      return false;
    }

    // Peanuts & Tree Nuts
    if (
      (allergy.includes("nut") || allergy.includes("peanut")) &&
      food.allergens.some((a) => a === "nuts" || a === "peanuts")
    ) {
      return false;
    }

    // Seafood / Shellfish / Fish
    if (
      (allergy.includes("shellfish") ||
        allergy.includes("seafood") ||
        allergy.includes("fish")) &&
      (food.allergens.some(
        (a) => a === "shellfish" || a === "seafood" || a === "fish"
      ) ||
        food.isFishOrSeafood)
    ) {
      return false;
    }

    // Eggs
    if (
      allergy.includes("egg") &&
      (food.allergens.includes("eggs") || food.isEgg)
    ) {
      return false;
    }

    // Soy & Soybeans
    if (allergy.includes("soy") && food.allergens.includes("soy")) {
      return false;
    }

    // Exact allergen string match
    if (food.allergens.includes(allergy)) {
      return false;
    }
  }

  return true;
}

const ALL_PLAN_FOODS: FoodTemplate[] = [
  ...INDIAN_FOOD_DATABASE,
  ...MEDITERRANEAN_FOOD_DATABASE,
  ...EAST_ASIAN_FOOD_DATABASE,
  ...LATIN_AMERICAN_FOOD_DATABASE,
  ...MIDDLE_EASTERN_FOOD_DATABASE,
  ...GLOBAL_FOOD_DATABASE,
];

let planFoodIndex: Map<string, FoodTemplate> | null = null;

function normalizeFoodKey(name: string): string {
  return name.toLowerCase().trim().replace(/\s+/g, " ");
}

function getPlanFoodIndex(): Map<string, FoodTemplate> {
  if (planFoodIndex) return planFoodIndex;
  const index = new Map<string, FoodTemplate>();
  for (const food of ALL_PLAN_FOODS) {
    const key = normalizeFoodKey(food.name);
    if (!index.has(key)) index.set(key, food);
  }
  for (const food of ALL_PLAN_FOODS) {
    const labelKey = normalizeFoodKey(food.label);
    if (!index.has(labelKey)) index.set(labelKey, food);
  }
  planFoodIndex = index;
  return index;
}

const GENERIC_TOKENS = new Set([
  "with",
  "and",
  "or",
  "in",
  "on",
  "of",
  "the",
  "a",
  "an",
  "steamed",
  "boiled",
  "grilled",
  "baked",
  "roasted",
  "fried",
  "pan",
  "seared",
  "fresh",
  "raw",
  "plain",
  "homemade",
  "homestyle",
  "traditional",
  "artisan",
  "classic",
  "low",
  "fat",
  "high",
  "protein",
  "whole",
  "grain",
  "unsweetened",
  "spiced",
  "masala",
  "curry",
  "salad",
  "soup",
  "bowl",
  "fillet",
  "style",
]);

function tokenizeFoodName(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 2 && !GENERIC_TOKENS.has(token));
}

let planNameIndex: Map<string, FoodTemplate> | null = null;
let planLabelIndex: Map<string, FoodTemplate> | null = null;

/**
 * The plan food with exactly this name, or the name the app shows for it
 * (`foodDisplayName`); with `labels`, also its short label ("Toor Dal"). No
 * fuzzy match: a correction re-reads names the app itself put on a logged
 * item without a table search ("Toor / Arhar Dal Fry" is not a corn tortilla).
 */
export function findPlanFoodByName(name: string, options: { labels?: boolean } = {}): FoodTemplate | undefined {
  if (!planNameIndex || !planLabelIndex) {
    planNameIndex = new Map();
    planLabelIndex = new Map();
    for (const food of ALL_PLAN_FOODS) {
      for (const key of [food.name, foodDisplayName(food.name), foodDisplayName(food.name, "jain")]) {
        const k = normalizeFoodKey(key);
        if (!planNameIndex.has(k)) planNameIndex.set(k, food);
      }
      const label = normalizeFoodKey(food.label);
      if (!planLabelIndex.has(label)) planLabelIndex.set(label, food);
    }
  }
  const key = normalizeFoodKey(name);
  return planNameIndex.get(key) ?? (options.labels ? planLabelIndex.get(key) : undefined);
}

/** Looks up a regional food template by exact name/label, falling back to token overlap. */
export function findPlanFoodTemplate(name: string): FoodTemplate | undefined {
  const key = normalizeFoodKey(name);
  if (!key) return undefined;

  const index = getPlanFoodIndex();
  const exact = index.get(key);
  if (exact) return exact;

  const stripped = normalizeFoodKey(name.replace(/\([^)]*\)/g, " "));
  const strippedMatch = index.get(stripped);
  if (strippedMatch) return strippedMatch;

  // Prefer a label substring match (e.g. "Vegetable Poha" -> "Poha").
  for (const food of ALL_PLAN_FOODS) {
    const labelLower = normalizeFoodKey(food.label);
    if (labelLower.length >= 4 && stripped.includes(labelLower)) {
      return food;
    }
  }

  const queryTokens = new Set(tokenizeFoodName(name));
  if (queryTokens.size === 0) return undefined;

  let bestFood: FoodTemplate | undefined;
  let bestScore = 0;
  for (const food of ALL_PLAN_FOODS) {
    const candidateTokens = new Set([
      ...tokenizeFoodName(food.name),
      ...tokenizeFoodName(food.label),
    ]);
    let hits = 0;
    for (const token of queryTokens) {
      if (candidateTokens.has(token)) hits += 1;
    }
    if (hits === 0) continue;
    // Favor higher overlap fraction relative to both query and candidate tokens.
    const score = hits / Math.sqrt(queryTokens.size * Math.max(1, candidateTokens.size));
    if (score > bestScore) {
      bestScore = score;
      bestFood = food;
    }
  }

  return bestScore >= 0.35 ? bestFood : undefined;
}
