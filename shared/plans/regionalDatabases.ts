import { normalizeName } from "../math";
import type { IndianRegion, MacroNutrients } from "../domain";
import type { CulinaryPreference, DietaryPreference, Flavor, GutBenefit, Micronutrient, Texture } from "../plans";
import foodDisplayName from "./foodDisplayName";

export type { CulinaryPreference, DietaryPreference };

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
export type BudgetTier = "budget" | "moderate" | "premium";

export const MEAL_TIMES = ["breakfast", "lunch", "dinner", "snack"] as const;
export type MealTime = (typeof MEAL_TIMES)[number];

/** Indian agricultural seasons for fresh produce preference. */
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
  costTier: BudgetTier;
  costPer100g: number; // in INR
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
  /**
   * Only for kitchens without a stove or induction (kettle, fridge, microwave):
   * soaked, no-cook staples a hostel room lives on. A kitchen that can cook
   * gets dal, roti and sabzi instead, so its plans don't change.
   */
  noStoveOnly?: boolean;
  /**
   * Eaten on a fasting day: no grains, pulses, onion, garlic, eggs
   * or meat; sabudana, kuttu, rajgira, potato, sweet potato, dairy, fruit and
   * nuts instead, cooked with sendha namak. A fasting day draws only on these.
   */
  fasting?: boolean;
  /** Only on a fasting day (sabudana khichdi, kuttu roti): never in an everyday plan. */
  fastingOnly?: boolean;
  /** Served only as a fermented side (never displacing a main vegetable dish). */
  fermentedSideOnly?: boolean;
  /** Seasons when this Indian produce item is fresh and in season. */
  seasons?: IndianSeason[];
};


// ---------------------------------------------------------------------------
// LOCALIZED INDIAN FOOD DATABASE (INR Pricing & Authentic Desi Staples)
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
    fasting: true,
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
    // Marinated in hung curd, no besan: fine on a fasting day.
    fasting: true,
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
    fasting: true,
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
    fasting: true,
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
    fasting: true,
  },

  // Animal Proteins (for "none" and eggetarian)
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
    fasting: true,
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
    fasting: true,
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
    fasting: true,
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
    fasting: true,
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
    fasting: true,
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
    fasting: true,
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
    fasting: true,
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
    fasting: true,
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
    fasting: true,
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
    fasting: true,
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
    fermentedSideOnly: true,
  },
  {
    name: "Neeragaram (Fermented Rice Water)",
    label: "Neeragaram",
    regions: ["south", "east"],
    meals: ["lunch", "dinner", "snack"],
    profile: { fiber: 0.2, sugar: 0.3, sodium: 180, satFat: 0.02, flavors: ["sour", "salty", "fresh"], textures: ["liquid"], gut: ["probiotic"], richIn: [] },
    category: "veg",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 4,
    macrosPer100g: { protein: 0.5, fat: 0.1, carbs: 2.8 },
    defaultGrams: 200,
    isRootVegetable: false,
    fermentedSideOnly: true,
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
    regions: ["east"],
  },

  // No-stove kitchens (kettle + fridge, hostel rooms): nothing below needs a
  // flame. Without these a kettle-only plan had no breakfast and missed its
  // protein.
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
    noStoveOnly: true,
    fasting: true,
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
    noStoveOnly: true,
    fasting: true,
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
    noStoveOnly: true,
    fasting: true,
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
    noStoveOnly: true,
  },

  // Fasting-day staples: sabudana, kuttu and rajgira stand in for
  // grains; potato for onion-garlic sabzi. Sendha namak, ghee or groundnut oil.
  {
    name: "Sabudana Khichdi (Fasting)",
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
    fasting: true,
    fastingOnly: true,
  },
  {
    name: "Kuttu Atta Roti (Buckwheat, Fasting)",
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
    fasting: true,
    fastingOnly: true,
  },
  {
    name: "Rajgira Roti (Amaranth, Fasting)",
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
    fasting: true,
    fastingOnly: true,
  },
  {
    // Paneer bhurji without onion or capsicum: tomato, jeera, green chilli, sendha namak.
    name: "Fasting Paneer Bhurji (No Onion)",
    label: "Fasting Paneer Bhurji",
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
    fasting: true,
    fastingOnly: true,
  },
  {
    name: "Fasting Aloo Jeera (Sendha Namak)",
    label: "Fasting Aloo",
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
    fasting: true,
    fastingOnly: true,
  },
];

// ---------------------------------------------------------------------------
// Helper Functions for Culinary & Religious Dietary Filtering
// ---------------------------------------------------------------------------
/**
 * Resolves the India-only food database and culinary id.
 */
export function getFoodDatabaseForCulinary(
  _culinaryPreference?: CulinaryPreference,
  _countryCode?: string
): {
  database: FoodTemplate[];
  resolvedCulinary: "indian";
} {
  return { database: INDIAN_FOOD_DATABASE, resolvedCulinary: "indian" };
}

/**
 * Validates whether a food template meets religious, cultural, and allergy requirements.
 */
export function isFoodAllowed(
  food: FoodTemplate,
  dietaryPreference: DietaryPreference,
  allergies: string[]
): boolean {
  const pref = dietaryPreference;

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
  } else {
    // Non-veg ("none"): excludes beef, veal and other cow or buffalo meat by default.
    const nameLower = food.name.toLowerCase();
    if (food.isBeef || /\b(beef|veal|brisket|carabeef)\b/.test(nameLower)) {
      return false;
    }
    // Only meat: "Cow Ghee" and buffalo milk are fine.
    if (food.isMeat && /\b(cow|ox|oxtail|buffalo|bison)\b/.test(nameLower)) {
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

const ALL_PLAN_FOODS: FoodTemplate[] = INDIAN_FOOD_DATABASE;

let planFoodIndex: Map<string, FoodTemplate> | null = null;

function getPlanFoodIndex(): Map<string, FoodTemplate> {
  if (planFoodIndex) return planFoodIndex;
  const index = new Map<string, FoodTemplate>();
  for (const food of ALL_PLAN_FOODS) {
    const key = normalizeName(food.name);
    if (!index.has(key)) index.set(key, food);
  }
  for (const food of ALL_PLAN_FOODS) {
    const labelKey = normalizeName(food.label);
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
        const k = normalizeName(key);
        if (!planNameIndex.has(k)) planNameIndex.set(k, food);
      }
      const label = normalizeName(food.label);
      if (!planLabelIndex.has(label)) planLabelIndex.set(label, food);
    }
  }
  const key = normalizeName(name);
  return planNameIndex.get(key) ?? (options.labels ? planLabelIndex.get(key) : undefined);
}

/** Looks up a regional food template by exact name/label, falling back to token overlap. */
export function findPlanFoodTemplate(name: string): FoodTemplate | undefined {
  const key = normalizeName(name);
  if (!key) return undefined;

  const index = getPlanFoodIndex();
  const exact = index.get(key);
  if (exact) return exact;

  const stripped = normalizeName(name.replace(/\([^)]*\)/g, " "));
  const strippedMatch = index.get(stripped);
  if (strippedMatch) return strippedMatch;

  // Prefer a label substring match (e.g. "Vegetable Poha" -> "Poha").
  for (const food of ALL_PLAN_FOODS) {
    const labelLower = normalizeName(food.label);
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

