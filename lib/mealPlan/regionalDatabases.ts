import type { MacroNutrients } from "../db/types";

export type FoodCategory =
  | "grain"
  | "protein"
  | "dairy"
  | "plant_protein"
  | "veg"
  | "fruit"
  | "fat";

export type BaseDietary = "veg" | "vegan" | "none";

export type DietaryPreference =
  | "none"
  | "vegetarian"
  | "veg"
  | "vegan"
  | "eggetarian"
  | "jain"
  | "pescatarian"
  | "halal"
  | "kosher";

export type CulinaryPreference =
  | "auto"
  | "east_asian"
  | "mediterranean"
  | "latin_american"
  | "middle_eastern"
  | "indian"
  | "global";

export type FoodTemplate = {
  name: string;
  category: FoodCategory;
  allergens: string[]; // e.g. ["lactose", "gluten", "nuts", "peanuts", "eggs", "soy", "shellfish", "fish", "wheat"]
  dietary: BaseDietary[]; // base dietary categories
  costTier: "budget" | "moderate" | "premium";
  costPer100g: number; // in INR if Indian locale, USD if global/international
  macrosPer100g: MacroNutrients;
  defaultGrams: number;
  // Specific nutritional / cultural / religious tags
  isEgg?: boolean;
  isFishOrSeafood?: boolean;
  isMeat?: boolean; // poultry, red meat
  isPork?: boolean; // pork, lard, gelatin
  isRootVegetable?: boolean; // potatoes, onions, garlic, carrots, radishes, sweet potatoes
  isDairy?: boolean;
  isHalal?: boolean;
  isKosher?: boolean;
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
    category: "protein",
    allergens: [],
    dietary: ["none"],
    costTier: "premium",
    costPer100g: 1.6,
    macrosPer100g: { protein: 28, fat: 7.5, carbs: 0 },
    defaultGrams: 140,
    isMeat: true,
    isKosher: true, // Kosher forequarter beef standard
    isHalal: true,
  },
  {
    name: "Huevos Revueltos (Scrambled Farm Eggs)",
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
];

// ---------------------------------------------------------------------------
// 5. LOCALIZED INDIAN FOOD DATABASE (INR Pricing & Authentic Desi Staples)
// Enhanced with Jain root-vegetable flags and cultural tags.
// ---------------------------------------------------------------------------
export const INDIAN_FOOD_DATABASE: FoodTemplate[] = [
  // Grains & Carbs
  {
    name: "Whole Wheat Roti / Phulka",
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
    name: "Masala Vegetable Oats Khichdi",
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
  },
  {
    name: "Raw Banana (Kacha Kela) Poriyal",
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
    name: "Sprouted Moong Chaat with Lemon",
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

  // Dairy (Paneer, Curd, Chaas)
  {
    name: "Low-Fat Paneer Bhurji",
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
    name: "Palak Paneer (Spinach Cottage Cheese)",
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
  },
  {
    name: "Spiced Chaas (Mint-Jeera Buttermilk)",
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
  },

  // Animal Proteins (for "none", eggetarian, pescatarian, halal, kosher)
  {
    name: "Boiled Eggs (Desi / Farm)",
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
    name: "Homestyle Chicken Curry (Skinless Breast)",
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
  },

  // Fruits
  {
    name: "Fresh Banana (Kela)",
    category: "fruit",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 5,
    macrosPer100g: { protein: 1.1, fat: 0.3, carbs: 23 },
    defaultGrams: 110,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Fresh Papaya Cubes",
    category: "fruit",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 5,
    macrosPer100g: { protein: 0.6, fat: 0.1, carbs: 11 },
    defaultGrams: 130,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Fresh Guava / Apple",
    category: "fruit",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 10,
    macrosPer100g: { protein: 1.5, fat: 0.4, carbs: 14 },
    defaultGrams: 120,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Fresh Pomegranate Arils (Anar)",
    category: "fruit",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "premium",
    costPer100g: 16,
    macrosPer100g: { protein: 1.7, fat: 1.2, carbs: 19 },
    defaultGrams: 100,
    isKosher: true,
    isHalal: true,
  },

  // Healthy Fats & Desi Superfoods
  {
    name: "Pure Desi Cow Ghee",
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
  },
  {
    name: "Roasted Makhana (Fox Nuts)",
    category: "fat",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "moderate",
    costPer100g: 60,
    macrosPer100g: { protein: 9.7, fat: 0.5, carbs: 76 },
    defaultGrams: 25,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Roasted Bhuna Chana (Bengal Gram)",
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
    name: "Raw Badam & Akhrot (Almonds & Walnuts)",
    category: "fat",
    allergens: ["nuts"],
    dietary: ["veg", "vegan", "none"],
    costTier: "premium",
    costPer100g: 100,
    macrosPer100g: { protein: 20, fat: 53, carbs: 18 },
    defaultGrams: 20,
    isKosher: true,
    isHalal: true,
  },
  {
    name: "Roasted Flax & Pumpkin Seeds",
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
    name: "Cold-Pressed Mustard / Peanut Oil",
    category: "fat",
    allergens: [],
    dietary: ["veg", "vegan", "none"],
    costTier: "budget",
    costPer100g: 20,
    macrosPer100g: { protein: 0, fat: 100, carbs: 0 },
    defaultGrams: 12,
    isKosher: true,
    isHalal: true,
  },
];

// ---------------------------------------------------------------------------
// 6. GLOBAL / WESTERN FOOD DATABASE (USD Pricing & International Staples)
// ---------------------------------------------------------------------------
export const GLOBAL_FOOD_DATABASE: FoodTemplate[] = [
  // Proteins (Animal)
  {
    name: "Grilled Chicken Breast",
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

  // Grains & Carbs
  {
    name: "Rolled Oats (Gluten-Free)",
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
];

// ---------------------------------------------------------------------------
// Helper Functions for Culinary & Religious Dietary Filtering
// ---------------------------------------------------------------------------

/**
 * Automatically determine the default culinary style based on country code.
 */
export function getDefaultCulinaryPreference(
  countryCode?: string
): "east_asian" | "mediterranean" | "latin_american" | "middle_eastern" | "indian" | "global" {
  if (!countryCode) return "global";
  const code = countryCode.toUpperCase();

  // South Asia / Indian
  if (["IN", "PK", "BD", "LK", "NP", "BT"].includes(code)) {
    return "indian";
  }

  // East & Southeast Asia
  if (
    ["JP", "KR", "CN", "TW", "HK", "VN", "TH", "SG", "MY", "PH", "ID"].includes(
      code
    )
  ) {
    return "east_asian";
  }

  // Mediterranean
  if (["GR", "IT", "ES", "PT", "CY", "HR", "MT"].includes(code)) {
    return "mediterranean";
  }

  // Latin America
  if (
    [
      "MX",
      "BR",
      "AR",
      "CO",
      "CL",
      "PE",
      "VE",
      "EC",
      "GT",
      "CU",
      "DO",
      "CR",
      "PA",
      "UY",
      "BO",
      "PY",
    ].includes(code)
  ) {
    return "latin_american";
  }

  // Middle East & North Africa
  if (
    [
      "AE",
      "SA",
      "QA",
      "KW",
      "OM",
      "BH",
      "EG",
      "TR",
      "LB",
      "JO",
      "IL",
      "IQ",
      "MA",
      "DZ",
      "TN",
      "YE",
    ].includes(code)
  ) {
    return "middle_eastern";
  }

  // Global / Western default (US, CA, GB, AU, NZ, DE, FR, etc.)
  return "global";
}

/**
 * Returns human-readable metadata for each culinary preference.
 */
export function getCulinaryMeta(
  culinary: CulinaryPreference,
  countryCode?: string
): {
  id: CulinaryPreference;
  label: string;
  description: string;
  flag: string;
} {
  switch (culinary) {
    case "auto": {
      const defaultResolved = getDefaultCulinaryPreference(countryCode);
      const sub = getCulinaryMeta(defaultResolved, countryCode);
      return {
        id: "auto",
        label: `Auto-Detect (${sub.label})`,
        description: `Tailored to your current country region (${sub.label})`,
        flag: "🌐",
      };
    }
    case "east_asian":
      return {
        id: "east_asian",
        label: "East Asian Cuisine",
        description:
          "Rice, soba noodles, silken/firm tofu, edamame, salmon, mackerel, miso soup, bok choy & nori.",
        flag: "🥢",
      };
    case "mediterranean":
      return {
        id: "mediterranean",
        label: "Mediterranean Cuisine",
        description:
          "Extra virgin olive oil, lentils, chickpeas, Greek yogurt, feta, sardines, wild tuna & sourdough.",
        flag: "🫒",
      };
    case "latin_american":
      return {
        id: "latin_american",
        label: "Latin American Cuisine",
        description:
          "Black beans, pinto beans, corn tortillas, plantains, flank steak, avocado & queso fresco.",
        flag: "🥑",
      };
    case "middle_eastern":
      return {
        id: "middle_eastern",
        label: "Middle Eastern Cuisine",
        description:
          "Hummus, tahini, lentil soup (shorbat adas), mujaddara, labneh, chicken shish tawook & halloumi.",
        flag: "🧆",
      };
    case "indian":
      return {
        id: "indian",
        label: "South Asian / Indian Cuisine",
        description:
          "Whole wheat roti, dals, chole, rajma, paneer, curd, khichdi, poha & wholesome desi staples.",
        flag: "🍛",
      };
    case "global":
    default:
      return {
        id: "global",
        label: "Global / Western Cuisine",
        description:
          "Rolled oats, quinoa, grilled chicken, Atlantic salmon, sweet potato, Greek yogurt & greens.",
        flag: "🥗",
      };
  }
}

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
    dietaryPreference === "veg" ? "vegetarian" : dietaryPreference ?? "none";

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
  const lowerAllergies = (allergies ?? []).map((a) => a.toLowerCase().trim());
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

/**
 * Returns a friendly display name for a dietary preference key.
 */
export function getDietaryPreferenceLabel(pref?: string): string {
  switch (pref) {
    case "vegan":
      return "Vegan";
    case "vegetarian":
    case "veg":
      return "Vegetarian";
    case "eggetarian":
      return "Eggetarian";
    case "jain":
      return "Jain Vegetarian";
    case "pescatarian":
      return "Pescatarian";
    case "halal":
      return "Halal";
    case "kosher":
      return "Kosher";
    case "none":
    default:
      return "No Preference";
  }
}
