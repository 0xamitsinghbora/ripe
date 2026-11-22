import type {
  DietPlan,
  DietPlanMeal,
  DietPlanMealFood,
} from "../server/types";
import { generateDietPlan as generateDietPlanFromServer } from "../server/api";
import generateId from "../db/id";
import type { MacroNutrients, ProfileData } from "../db/types";
import {
  formatCurrency,
  getUserLocaleInfo,
} from "../units/localization";
import {
  FoodTemplate,
  FoodCategory,
  DietaryPreference,
  CulinaryPreference,
  EAST_ASIAN_FOOD_DATABASE,
  MEDITERRANEAN_FOOD_DATABASE,
  LATIN_AMERICAN_FOOD_DATABASE,
  MIDDLE_EASTERN_FOOD_DATABASE,
  INDIAN_FOOD_DATABASE,
  GLOBAL_FOOD_DATABASE,
  getDefaultCulinaryPreference,
  getCulinaryMeta,
  getFoodDatabaseForCulinary,
  isFoodAllowed,
  getDietaryPreferenceLabel,
} from "./regionalDatabases";

export {
  FoodTemplate,
  FoodCategory,
  DietaryPreference,
  CulinaryPreference,
  EAST_ASIAN_FOOD_DATABASE,
  MEDITERRANEAN_FOOD_DATABASE,
  LATIN_AMERICAN_FOOD_DATABASE,
  MIDDLE_EASTERN_FOOD_DATABASE,
  INDIAN_FOOD_DATABASE,
  GLOBAL_FOOD_DATABASE,
  getDefaultCulinaryPreference,
  getCulinaryMeta,
  getFoodDatabaseForCulinary,
  isFoodAllowed,
  getDietaryPreferenceLabel,
};

export type MealPlanOptions = {
  dietaryPreference: DietaryPreference;
  culinaryPreference?: CulinaryPreference;
  allergies: string[];
  monthlyBudget: string;
  mealsPerDay?: number;
  targetCalories?: number;
  targetMacros?: MacroNutrients;
  profile?: ProfileData;
};

function calculateFoodCalories(macros: MacroNutrients): number {
  return Math.round(macros.protein * 4 + macros.carbs * 4 + macros.fat * 9);
}

function scaleFoodItem(
  food: FoodTemplate,
  targetCalories: number,
  fraction: number
): DietPlanMealFood {
  const desiredCalories = Math.max(50, targetCalories * fraction);
  const baseCaloriesPer100g = calculateFoodCalories(food.macrosPer100g);
  const grams = Math.max(
    15,
    Math.round((desiredCalories / (baseCaloriesPer100g || 100)) * 100)
  );
  const factor = grams / 100;

  const macros: MacroNutrients = {
    protein: Math.round(food.macrosPer100g.protein * factor * 10) / 10,
    fat: Math.round(food.macrosPer100g.fat * factor * 10) / 10,
    carbs: Math.round(food.macrosPer100g.carbs * factor * 10) / 10,
  };

  return {
    name: food.name,
    grams,
    macros,
    calories: calculateFoodCalories(macros),
  };
}

function createPortionedFoodItem(
  food: FoodTemplate,
  grams: number
): DietPlanMealFood {
  const safeGrams = Math.max(10, Math.round(grams));
  const factor = safeGrams / 100;

  const macros: MacroNutrients = {
    protein: Math.round(food.macrosPer100g.protein * factor * 10) / 10,
    fat: Math.round(food.macrosPer100g.fat * factor * 10) / 10,
    carbs: Math.round(food.macrosPer100g.carbs * factor * 10) / 10,
  };

  return {
    name: food.name,
    grams: safeGrams,
    macros,
    calories: calculateFoodCalories(macros),
  };
}

type MealSlotSpec = {
  name: string;
  mealType: "breakfast" | "lunch" | "dinner" | "snack";
  calorieRatio: number;
  categories: { category: FoodCategory; fraction: number }[];
};

function getMealSlotsForCulinary(
  culinary: "east_asian" | "mediterranean" | "latin_american" | "middle_eastern" | "indian" | "global",
  mealsPerDay: number,
  dietaryPreference: DietaryPreference
): MealSlotSpec[] {
  const isVegan = dietaryPreference === "vegan";
  const isVeg = dietaryPreference === "vegetarian" || dietaryPreference === "veg" || dietaryPreference === "jain";
  const isEgg = dietaryPreference === "eggetarian";
  const isKosher = dietaryPreference === "kosher";
  const isHalal = dietaryPreference === "halal";
  const isPescatarian = dietaryPreference === "pescatarian";
  const isOmni = dietaryPreference === "none" || isHalal || isKosher;

  // Determine breakfast protein category
  const bfastProteinCat: FoodCategory =
    isVegan ? "plant_protein" : isVeg ? "dairy" : "protein";

  // Determine lunch/dinner primary protein category
  const mainProteinCat: FoodCategory =
    isOmni || isPescatarian || isEgg ? "protein" : isVeg ? "dairy" : "plant_protein";

  if (culinary === "east_asian") {
    return mealsPerDay === 4
      ? [
          {
            name: "Traditional Washoku Breakfast (Miso Soup, Steamed Rice, Tofu & Nori)",
            mealType: "breakfast",
            calorieRatio: 0.28,
            categories: [
              { category: "grain", fraction: 0.45 },
              { category: bfastProteinCat, fraction: 0.3 },
              { category: "fruit", fraction: 0.15 },
              { category: "fat", fraction: 0.1 },
            ],
          },
          {
            name: "Bento & Soba Lunch (Soba Noodles, Edamame, Bok Choy & Protein)",
            mealType: "lunch",
            calorieRatio: 0.34,
            categories: [
              { category: mainProteinCat, fraction: 0.4 },
              { category: "plant_protein", fraction: 0.25 },
              { category: "grain", fraction: 0.25 },
              { category: "veg", fraction: 0.1 },
            ],
          },
          {
            name: "Teishoku Dinner (Steamed Rice, Protein, Kimchi & Seaweed)",
            mealType: "dinner",
            calorieRatio: 0.28,
            categories: [
              { category: mainProteinCat, fraction: 0.45 },
              { category: "grain", fraction: 0.3 },
              { category: "veg", fraction: 0.15 },
              { category: "fat", fraction: 0.1 },
            ],
          },
          {
            name: "Afternoon Zen Snack (Steamed Edamame & Asian Pear)",
            mealType: "snack",
            calorieRatio: 0.1,
            categories: [
              { category: "fat", fraction: 0.5 },
              { category: "fruit", fraction: 0.5 },
            ],
          },
        ]
      : [
          {
            name: "Traditional Washoku Breakfast (Miso Soup, Steamed Rice, Tofu & Nori)",
            mealType: "breakfast",
            calorieRatio: 0.3,
            categories: [
              { category: "grain", fraction: 0.45 },
              { category: bfastProteinCat, fraction: 0.3 },
              { category: "fruit", fraction: 0.15 },
              { category: "fat", fraction: 0.1 },
            ],
          },
          {
            name: "Wholesome Bento Lunch (Soba Noodles, Edamame, Bok Choy & Protein)",
            mealType: "lunch",
            calorieRatio: 0.38,
            categories: [
              { category: mainProteinCat, fraction: 0.4 },
              { category: "plant_protein", fraction: 0.25 },
              { category: "grain", fraction: 0.25 },
              { category: "veg", fraction: 0.1 },
            ],
          },
          {
            name: "Nourishing Teishoku Dinner (Steamed Rice, Protein, Kimchi & Seaweed)",
            mealType: "dinner",
            calorieRatio: 0.32,
            categories: [
              { category: mainProteinCat, fraction: 0.45 },
              { category: "grain", fraction: 0.3 },
              { category: "veg", fraction: 0.15 },
              { category: "fat", fraction: 0.1 },
            ],
          },
        ];
  }

  if (culinary === "mediterranean") {
    return mealsPerDay === 4
      ? [
          {
            name: "Mediterranean Sunrise Breakfast (Sourdough, Greek Yogurt & EVOO)",
            mealType: "breakfast",
            calorieRatio: 0.28,
            categories: [
              { category: "grain", fraction: 0.45 },
              { category: isVegan ? "plant_protein" : "dairy", fraction: 0.3 },
              { category: "fruit", fraction: 0.15 },
              { category: "fat", fraction: 0.1 },
            ],
          },
          {
            name: "Aegean Mezze Lunch (Braised Chickpeas, Feta / Fish, Greek Salad & Olive Oil)",
            mealType: "lunch",
            calorieRatio: 0.34,
            categories: [
              { category: mainProteinCat, fraction: 0.4 },
              { category: "plant_protein", fraction: 0.25 },
              { category: "grain", fraction: 0.25 },
              { category: "veg", fraction: 0.1 },
            ],
          },
          {
            name: "Riviera Coastal Dinner (Wild Sardines / Tuna / Lentils, Roasted Zucchini & Farro)",
            mealType: "dinner",
            calorieRatio: 0.28,
            categories: [
              { category: mainProteinCat, fraction: 0.45 },
              { category: "grain", fraction: 0.3 },
              { category: "veg", fraction: 0.15 },
              { category: "fat", fraction: 0.1 },
            ],
          },
          {
            name: "Mediterranean Fuel Snack (Raw Walnuts, Fresh Figs & Greek Yogurt)",
            mealType: "snack",
            calorieRatio: 0.1,
            categories: [
              { category: "fat", fraction: 0.5 },
              { category: "fruit", fraction: 0.5 },
            ],
          },
        ]
      : [
          {
            name: "Mediterranean Morning (Sourdough, Greek Yogurt / Eggs, Vine Tomatoes & EVOO)",
            mealType: "breakfast",
            calorieRatio: 0.3,
            categories: [
              { category: "grain", fraction: 0.45 },
              { category: isVegan ? "plant_protein" : "dairy", fraction: 0.3 },
              { category: "fruit", fraction: 0.15 },
              { category: "fat", fraction: 0.1 },
            ],
          },
          {
            name: "Aegean Mezze Lunch (Braised Chickpeas / Lentils, Feta / Tuna & Greek Salad)",
            mealType: "lunch",
            calorieRatio: 0.38,
            categories: [
              { category: mainProteinCat, fraction: 0.4 },
              { category: "plant_protein", fraction: 0.25 },
              { category: "grain", fraction: 0.25 },
              { category: "veg", fraction: 0.1 },
            ],
          },
          {
            name: "Riviera Dinner (Grilled Sardines / Tuna / Chicken / Lentils, Roasted Zucchini & Farro)",
            mealType: "dinner",
            calorieRatio: 0.32,
            categories: [
              { category: mainProteinCat, fraction: 0.45 },
              { category: "grain", fraction: 0.3 },
              { category: "veg", fraction: 0.15 },
              { category: "fat", fraction: 0.1 },
            ],
          },
        ];
  }

  if (culinary === "latin_american") {
    return mealsPerDay === 4
      ? [
          {
            name: "Desayuno Nutritivo (Corn Tortillas, Huevos / Frijoles, Panela & Avocado)",
            mealType: "breakfast",
            calorieRatio: 0.28,
            categories: [
              { category: "grain", fraction: 0.45 },
              { category: bfastProteinCat, fraction: 0.3 },
              { category: "fruit", fraction: 0.15 },
              { category: "fat", fraction: 0.1 },
            ],
          },
          {
            name: "Almuerzo Tradicional (Pechuga a la Plancha / Frijoles, Arroz & Fajita Veggies)",
            mealType: "lunch",
            calorieRatio: 0.34,
            categories: [
              { category: mainProteinCat, fraction: 0.4 },
              { category: "plant_protein", fraction: 0.25 },
              { category: "grain", fraction: 0.25 },
              { category: "veg", fraction: 0.1 },
            ],
          },
          {
            name: "Cena Saludable (Frijoles Negros, Tortillas, Flank Steak / Fish & Aguacate)",
            mealType: "dinner",
            calorieRatio: 0.28,
            categories: [
              { category: mainProteinCat, fraction: 0.45 },
              { category: "grain", fraction: 0.3 },
              { category: "veg", fraction: 0.15 },
              { category: "fat", fraction: 0.1 },
            ],
          },
          {
            name: "Merienda Latina (Papaya / Mango Slices & Pepitas Pumpkin Seeds)",
            mealType: "snack",
            calorieRatio: 0.1,
            categories: [
              { category: "fat", fraction: 0.5 },
              { category: "fruit", fraction: 0.5 },
            ],
          },
        ]
      : [
          {
            name: "Desayuno Completo (Nixtamal Tortillas, Huevos / Frijoles, Queso Panela & Avocado)",
            mealType: "breakfast",
            calorieRatio: 0.3,
            categories: [
              { category: "grain", fraction: 0.45 },
              { category: bfastProteinCat, fraction: 0.3 },
              { category: "fruit", fraction: 0.15 },
              { category: "fat", fraction: 0.1 },
            ],
          },
          {
            name: "Almuerzo Tradicional (Pechuga de Pollo / Carne Asada / Frijoles, Arroz & Fajita Veggies)",
            mealType: "lunch",
            calorieRatio: 0.38,
            categories: [
              { category: mainProteinCat, fraction: 0.4 },
              { category: "plant_protein", fraction: 0.25 },
              { category: "grain", fraction: 0.25 },
              { category: "veg", fraction: 0.1 },
            ],
          },
          {
            name: "Cena Casera (Frijoles Negros, Tortillas, Flank Steak / Fish, Plantains & Aguacate)",
            mealType: "dinner",
            calorieRatio: 0.32,
            categories: [
              { category: mainProteinCat, fraction: 0.45 },
              { category: "grain", fraction: 0.3 },
              { category: "veg", fraction: 0.15 },
              { category: "fat", fraction: 0.1 },
            ],
          },
        ];
  }

  if (culinary === "middle_eastern") {
    return mealsPerDay === 4
      ? [
          {
            name: "Levantine Morning (Whole Wheat Khubz / Pita, Labneh with Za'atar & Cucumbers)",
            mealType: "breakfast",
            calorieRatio: 0.28,
            categories: [
              { category: "grain", fraction: 0.45 },
              { category: isVegan ? "plant_protein" : "dairy", fraction: 0.3 },
              { category: "fruit", fraction: 0.15 },
              { category: "fat", fraction: 0.1 },
            ],
          },
          {
            name: "Middle Eastern Mezze Lunch (Creamy Hummus, Shorbat Adas, Shish Tawook & Flatbread)",
            mealType: "lunch",
            calorieRatio: 0.34,
            categories: [
              { category: mainProteinCat, fraction: 0.4 },
              { category: "plant_protein", fraction: 0.25 },
              { category: "grain", fraction: 0.25 },
              { category: "veg", fraction: 0.1 },
            ],
          },
          {
            name: "Shorbat Adas & Grill Dinner (Red Lentil Soup, Shish Tawook / Sea Bass & Tahini)",
            mealType: "dinner",
            calorieRatio: 0.28,
            categories: [
              { category: mainProteinCat, fraction: 0.45 },
              { category: "grain", fraction: 0.3 },
              { category: "veg", fraction: 0.15 },
              { category: "fat", fraction: 0.1 },
            ],
          },
          {
            name: "Souk Snack (Hummus with Persian Cucumbers & Fresh Medjool Dates)",
            mealType: "snack",
            calorieRatio: 0.1,
            categories: [
              { category: "fat", fraction: 0.5 },
              { category: "fruit", fraction: 0.5 },
            ],
          },
        ]
      : [
          {
            name: "Levantine Sunrise (Whole Wheat Khubz, Labneh with Za'atar, Cucumbers & Eggs)",
            mealType: "breakfast",
            calorieRatio: 0.3,
            categories: [
              { category: "grain", fraction: 0.45 },
              { category: isVegan ? "plant_protein" : "dairy", fraction: 0.3 },
              { category: "fruit", fraction: 0.15 },
              { category: "fat", fraction: 0.1 },
            ],
          },
          {
            name: "Middle Eastern Mezze (Hummus with Tahini, Mujaddara, Shish Tawook & Flatbread)",
            mealType: "lunch",
            calorieRatio: 0.38,
            categories: [
              { category: mainProteinCat, fraction: 0.4 },
              { category: "plant_protein", fraction: 0.25 },
              { category: "grain", fraction: 0.25 },
              { category: "veg", fraction: 0.1 },
            ],
          },
          {
            name: "Shorbat Adas & Grill Dinner (Fragrant Lentil Soup, Shish Tawook / Fish & Brown Basmati)",
            mealType: "dinner",
            calorieRatio: 0.32,
            categories: [
              { category: mainProteinCat, fraction: 0.45 },
              { category: "grain", fraction: 0.3 },
              { category: "veg", fraction: 0.15 },
              { category: "fat", fraction: 0.1 },
            ],
          },
        ];
  }

  if (culinary === "indian") {
    return mealsPerDay === 4
      ? [
          {
            name:
              isOmni
                ? "Protein Desi Breakfast (Egg Bhurji & Roti)"
                : isEgg
                ? "Egg Desi Breakfast (Boiled Eggs & Roti / Poha)"
                : isVeg
                ? "Desi Breakfast (Besan Chilla / Poha & Dahi)"
                : "Plant-Powered Desi Breakfast (Besan Chilla & Sprouts)",
            mealType: "breakfast",
            calorieRatio: 0.28,
            categories: [
              { category: "grain", fraction: 0.45 },
              {
                category:
                  isOmni || isEgg
                    ? "protein"
                    : isVeg
                    ? "dairy"
                    : "plant_protein",
                fraction: 0.3,
              },
              { category: "fruit", fraction: 0.15 },
              { category: "fat", fraction: 0.1 },
            ],
          },
          {
            name:
              isOmni
                ? "High-Protein Thali Lunch (Chicken/Fish, Dal & Roti)"
                : isVeg
                ? "Wholesome Thali Lunch (Dal Tadka, Paneer, Roti & Salad)"
                : "High-Protein Vegan Thali (Dal, Soya Masala & Rice)",
            mealType: "lunch",
            calorieRatio: 0.34,
            categories: [
              {
                category:
                  isOmni
                    ? "protein"
                    : isVeg
                    ? "dairy"
                    : "plant_protein",
                fraction: 0.4,
              },
              { category: "plant_protein", fraction: 0.25 },
              { category: "grain", fraction: 0.25 },
              { category: "veg", fraction: 0.1 },
            ],
          },
          {
            name:
              isOmni
                ? "Sustaining Desi Dinner (Chicken Tikka / Dal & Rice)"
                : isVeg
                ? "Nourishing Dinner (Rajma / Dal Khichdi & Sabzi)"
                : "Sustaining Dinner (Chole / Tofu Masala & Brown Rice)",
            mealType: "dinner",
            calorieRatio: 0.28,
            categories: [
              { category: isOmni ? "protein" : "plant_protein", fraction: 0.45 },
              { category: "grain", fraction: 0.3 },
              { category: "veg", fraction: 0.15 },
              { category: "fat", fraction: 0.1 },
            ],
          },
          {
            name: "Evening Chai-Time Snack (Makhana, Chana & Chaas)",
            mealType: "snack",
            calorieRatio: 0.1,
            categories: [
              { category: "fat", fraction: 0.5 },
              { category: isVegan ? "fruit" : "dairy", fraction: 0.5 },
            ],
          },
        ]
      : [
          {
            name:
              isOmni
                ? "Protein Desi Breakfast (Egg Bhurji & Roti)"
                : isEgg
                ? "Egg Desi Breakfast (Boiled Eggs & Roti / Poha)"
                : isVeg
                ? "Desi Breakfast (Besan Chilla / Poha & Dahi)"
                : "Plant-Powered Desi Breakfast (Besan Chilla & Sprouts)",
            mealType: "breakfast",
            calorieRatio: 0.3,
            categories: [
              { category: "grain", fraction: 0.45 },
              {
                category:
                  isOmni || isEgg
                    ? "protein"
                    : isVeg
                    ? "dairy"
                    : "plant_protein",
                fraction: 0.3,
              },
              { category: "fruit", fraction: 0.15 },
              { category: "fat", fraction: 0.1 },
            ],
          },
          {
            name:
              isOmni
                ? "High-Protein Thali Lunch (Chicken/Fish, Dal & Roti)"
                : isVeg
                ? "Wholesome Thali Lunch (Dal Tadka, Paneer, Roti & Salad)"
                : "High-Protein Vegan Thali (Dal, Soya Masala & Rice)",
            mealType: "lunch",
            calorieRatio: 0.38,
            categories: [
              {
                category:
                  isOmni
                    ? "protein"
                    : isVeg
                    ? "dairy"
                    : "plant_protein",
                fraction: 0.4,
              },
              { category: "plant_protein", fraction: 0.25 },
              { category: "grain", fraction: 0.25 },
              { category: "veg", fraction: 0.1 },
            ],
          },
          {
            name:
              isOmni
                ? "Sustaining Desi Dinner (Chicken Tikka / Dal & Rice)"
                : isVeg
                ? "Nourishing Dinner (Rajma / Dal Khichdi & Sabzi)"
                : "Sustaining Dinner (Chole / Tofu Masala & Brown Rice)",
            mealType: "dinner",
            calorieRatio: 0.32,
            categories: [
              { category: isOmni ? "protein" : "plant_protein", fraction: 0.45 },
              { category: "grain", fraction: 0.3 },
              { category: "veg", fraction: 0.15 },
              { category: "fat", fraction: 0.1 },
            ],
          },
        ];
  }

  // Global / Western fallback
  return mealsPerDay === 4
    ? [
        {
          name: "Energizing Breakfast",
          mealType: "breakfast",
          calorieRatio: 0.28,
          categories: [
            { category: "grain", fraction: 0.45 },
            { category: isVegan ? "plant_protein" : "dairy", fraction: 0.3 },
            { category: "fruit", fraction: 0.15 },
            { category: "fat", fraction: 0.1 },
          ],
        },
        {
          name: "Nutrient-Dense Lunch",
          mealType: "lunch",
          calorieRatio: 0.34,
          categories: [
            { category: mainProteinCat, fraction: 0.45 },
            { category: "grain", fraction: 0.35 },
            { category: "veg", fraction: 0.1 },
            { category: "fat", fraction: 0.1 },
          ],
        },
        {
          name: "Sustaining Dinner",
          mealType: "dinner",
          calorieRatio: 0.28,
          categories: [
            { category: mainProteinCat, fraction: 0.45 },
            { category: "grain", fraction: 0.3 },
            { category: "veg", fraction: 0.15 },
            { category: "fat", fraction: 0.1 },
          ],
        },
        {
          name: "Mid-Day Fuel Snack",
          mealType: "snack",
          calorieRatio: 0.1,
          categories: [
            { category: "fruit", fraction: 0.5 },
            { category: "fat", fraction: 0.5 },
          ],
        },
      ]
    : [
        {
          name: "Power Breakfast",
          mealType: "breakfast",
          calorieRatio: 0.3,
          categories: [
            { category: "grain", fraction: 0.45 },
            { category: isVegan ? "plant_protein" : "dairy", fraction: 0.3 },
            { category: "fruit", fraction: 0.15 },
            { category: "fat", fraction: 0.1 },
          ],
        },
        {
          name: "Wholesome Lunch",
          mealType: "lunch",
          calorieRatio: 0.38,
          categories: [
            { category: mainProteinCat, fraction: 0.45 },
            { category: "grain", fraction: 0.35 },
            { category: "veg", fraction: 0.1 },
            { category: "fat", fraction: 0.1 },
          ],
        },
        {
          name: "Nourishing Dinner",
          mealType: "dinner",
          calorieRatio: 0.32,
          categories: [
            { category: mainProteinCat, fraction: 0.45 },
            { category: "grain", fraction: 0.3 },
            { category: "veg", fraction: 0.15 },
            { category: "fat", fraction: 0.1 },
          ],
        },
      ];
}

/**
 * Generates an offline personalized meal plan adhering to localized region,
 * culinary style, religious dietary guidelines, allergies, and budget.
 */
function generateLocalMealPlan(options: MealPlanOptions): DietPlan {
  const {
    dietaryPreference = "none",
    culinaryPreference,
    allergies = [],
    monthlyBudget = "moderate",
    mealsPerDay = 3,
    targetCalories = 2000,
    targetMacros,
    profile,
  } = options;

  const userGoal = profile?.goal ?? "maintain";
  const finalTargetMacros: MacroNutrients = targetMacros ?? (
    userGoal === "lose"
      ? {
          protein: Math.round((targetCalories * 0.32) / 4),
          fat: Math.round((targetCalories * 0.22) / 9),
          carbs: Math.round((targetCalories * 0.46) / 4),
        }
      : userGoal === "gain"
      ? {
          protein: Math.round((targetCalories * 0.25) / 4),
          fat: Math.round((targetCalories * 0.25) / 9),
          carbs: Math.round((targetCalories * 0.50) / 4),
        }
      : {
          protein: Math.round((targetCalories * 0.28) / 4),
          fat: Math.round((targetCalories * 0.24) / 9),
          carbs: Math.round((targetCalories * 0.48) / 4),
        }
  );

  const userCountry = profile?.country;
  const localeInfo = getUserLocaleInfo(userCountry);

  // Resolve culinary preference & database
  const selectedCulinaryPref =
    culinaryPreference ?? (profile?.culinaryPreference as CulinaryPreference) ?? "auto";
  const { database: rawDatabase, resolvedCulinary } = getFoodDatabaseForCulinary(
    selectedCulinaryPref,
    userCountry
  );
  const culinaryMeta = getCulinaryMeta(resolvedCulinary, userCountry);

  // Currency normalization factor:
  // If user locale is India (INR), but cuisine is non-Indian (USD-based), scale by ~80
  // If user locale is Global/US (USD), but cuisine is Indian (INR-based), scale by ~1/80
  const currencyMultiplier =
    localeInfo.isIndianRegion && resolvedCulinary !== "indian"
      ? 80
      : !localeInfo.isIndianRegion && resolvedCulinary === "indian"
      ? 1 / 80
      : 1;

  const foodDatabase: FoodTemplate[] = rawDatabase.map((f) => ({
    ...f,
    costPer100g: f.costPer100g * currencyMultiplier,
  }));

  // Filter foods by dietary preference and allergies
  const allowedFoods = foodDatabase.filter((f) =>
    isFoodAllowed(f, dietaryPreference, allergies)
  );

  const getFoodsByCategory = (category: FoodCategory): FoodTemplate[] => {
    const list = allowedFoods.filter((f) => f.category === category);
    if (list.length > 0) return list;
    return allowedFoods;
  };

  const parsedBudgetNumber = parseInt(monthlyBudget.replace(/[^0-9]/g, ""), 10);
  const isBudgetLow =
    monthlyBudget === "budget" ||
    (localeInfo.isIndianRegion
      ? parsedBudgetNumber < 5000
      : parsedBudgetNumber < 250);

  // Preference sorter by budget
  const sortByBudget = (foods: FoodTemplate[]) => {
    if (isBudgetLow) {
      return [...foods].sort((a, b) => a.costPer100g - b.costPer100g);
    }
    return foods;
  };

  // Get culturally authentic meal slots
  const mealSlots = getMealSlotsForCulinary(
    resolvedCulinary,
    mealsPerDay,
    dietaryPreference
  );

  type DraftMealItem = {
    template: FoodTemplate;
    category: FoodCategory;
    grams: number;
    macros: MacroNutrients;
    calories: number;
    cost: number;
  };

  type DraftSlot = {
    name: string;
    mealType: "breakfast" | "lunch" | "dinner" | "snack";
    slotTargetCalories: number;
    slotTargetProtein: number;
    slotTargetFat: number;
    slotTargetCarbs: number;
    items: DraftMealItem[];
  };

  const draftSlots: DraftSlot[] = [];
  const isKosherDiet = dietaryPreference === "kosher";

  mealSlots.forEach((slot, slotIdx) => {
    const slotTargetCalories = Math.round(targetCalories * slot.calorieRatio);
    const slotTargetProtein = finalTargetMacros.protein * slot.calorieRatio;
    const slotTargetFat = finalTargetMacros.fat * slot.calorieRatio;
    const slotTargetCarbs = finalTargetMacros.carbs * slot.calorieRatio;

    // Pick templates for this slot's category specifications
    let chosenTemplates = slot.categories.map((catSpec, catIdx) => {
      let pool = getFoodsByCategory(catSpec.category);
      if (pool.length === 0) {
        pool = allowedFoods;
      }
      const sortedPool = sortByBudget(pool);
      const selected = sortedPool[(slotIdx * 2 + catIdx) % sortedPool.length];
      return { template: selected, category: catSpec.category };
    });

    // Kosher separation enforcement:
    // If slot has meat, exclude any dairy items from this slot
    if (isKosherDiet) {
      const hasMeat = chosenTemplates.some(
        (t) => t.template.isMeat === true || (t.template.category === "protein" && !t.template.isFishOrSeafood && !t.template.isEgg)
      );
      if (hasMeat) {
        chosenTemplates = chosenTemplates.map((t) => {
          if (t.template.isDairy || t.category === "dairy") {
            const nonDairyPool = getFoodsByCategory("plant_protein").filter(
              (p) => !p.isDairy
            );
            const fallback = nonDairyPool.length > 0 ? nonDairyPool[0] : t.template;
            return { template: fallback, category: "plant_protein" as FoodCategory };
          }
          return t;
        });
      }
    }

    const proteinItems = chosenTemplates.filter(
      (i) =>
        i.category === "protein" ||
        i.category === "plant_protein" ||
        i.category === "dairy"
    );
    const grainItems = chosenTemplates.filter((i) => i.category === "grain");
    const fruitItems = chosenTemplates.filter((i) => i.category === "fruit");
    const vegItems = chosenTemplates.filter((i) => i.category === "veg");
    const fatItems = chosenTemplates.filter((i) => i.category === "fat");

    const items: DraftMealItem[] = [];

    // 1. Portion Veg items (healthy volume & fiber, minor macros)
    vegItems.forEach((v) => {
      const grams = 120;
      const factor = grams / 100;
      const macros: MacroNutrients = {
        protein: Math.round(v.template.macrosPer100g.protein * factor * 10) / 10,
        fat: Math.round(v.template.macrosPer100g.fat * factor * 10) / 10,
        carbs: Math.round(v.template.macrosPer100g.carbs * factor * 10) / 10,
      };
      items.push({
        template: v.template,
        category: v.category,
        grams,
        macros,
        calories: calculateFoodCalories(macros),
        cost: (grams / 100) * v.template.costPer100g,
      });
    });

    // 2. Portion Fruit items (100g baseline fruit snack / breakfast)
    fruitItems.forEach((fr) => {
      const grams = 100;
      const factor = grams / 100;
      const macros: MacroNutrients = {
        protein: Math.round(fr.template.macrosPer100g.protein * factor * 10) / 10,
        fat: Math.round(fr.template.macrosPer100g.fat * factor * 10) / 10,
        carbs: Math.round(fr.template.macrosPer100g.carbs * factor * 10) / 10,
      };
      items.push({
        template: fr.template,
        category: fr.category,
        grams,
        macros,
        calories: calculateFoodCalories(macros),
        cost: (grams / 100) * fr.template.costPer100g,
      });
    });

    // 3. Portion Protein items to satisfy slot protein target
    const currentProteinSoFar = items.reduce((s, it) => s + it.macros.protein, 0);
    const proteinNeeded = Math.max(12, slotTargetProtein - currentProteinSoFar);

    proteinItems.forEach((pr, prIdx) => {
      const share = proteinItems.length === 1 ? 1.0 : prIdx === 0 ? 0.6 : 0.4;
      const allocatedP = proteinNeeded * share;
      const baseP = Math.max(pr.template.macrosPer100g.protein, 5);
      const rawGrams = (allocatedP / baseP) * 100;
      const grams = Math.max(40, Math.min(320, Math.round(rawGrams / 5) * 5));
      const factor = grams / 100;
      const macros: MacroNutrients = {
        protein: Math.round(pr.template.macrosPer100g.protein * factor * 10) / 10,
        fat: Math.round(pr.template.macrosPer100g.fat * factor * 10) / 10,
        carbs: Math.round(pr.template.macrosPer100g.carbs * factor * 10) / 10,
      };
      items.push({
        template: pr.template,
        category: pr.category,
        grams,
        macros,
        calories: calculateFoodCalories(macros),
        cost: (grams / 100) * pr.template.costPer100g,
      });
    });

    // 4. Portion Grain items to satisfy remaining slot carb target
    const currentCarbsSoFar = items.reduce((s, it) => s + it.macros.carbs, 0);
    const carbsNeeded = Math.max(10, slotTargetCarbs - currentCarbsSoFar);

    grainItems.forEach((gr) => {
      const share = 1.0 / Math.max(1, grainItems.length);
      const allocatedC = carbsNeeded * share;
      const baseC = Math.max(gr.template.macrosPer100g.carbs, 18);
      const rawGrams = (allocatedC / baseC) * 100;
      const grams = Math.max(35, Math.min(280, Math.round(rawGrams / 5) * 5));
      const factor = grams / 100;
      const macros: MacroNutrients = {
        protein: Math.round(gr.template.macrosPer100g.protein * factor * 10) / 10,
        fat: Math.round(gr.template.macrosPer100g.fat * factor * 10) / 10,
        carbs: Math.round(gr.template.macrosPer100g.carbs * factor * 10) / 10,
      };
      items.push({
        template: gr.template,
        category: gr.category,
        grams,
        macros,
        calories: calculateFoodCalories(macros),
        cost: (grams / 100) * gr.template.costPer100g,
      });
    });

    // 5. Portion Fat items to satisfy remaining slot fat target
    const currentFatSoFar = items.reduce((s, it) => s + it.macros.fat, 0);
    const fatNeeded = Math.max(0, slotTargetFat - currentFatSoFar);

    fatItems.forEach((ft) => {
      const baseF = Math.max(ft.template.macrosPer100g.fat, 25);
      const rawGrams = fatNeeded > 2 ? (fatNeeded / baseF) * 100 : 8;
      const grams = Math.max(5, Math.min(35, Math.round(rawGrams / 5) * 5));
      const factor = grams / 100;
      const macros: MacroNutrients = {
        protein: Math.round(ft.template.macrosPer100g.protein * factor * 10) / 10,
        fat: Math.round(ft.template.macrosPer100g.fat * factor * 10) / 10,
        carbs: Math.round(ft.template.macrosPer100g.carbs * factor * 10) / 10,
      };
      items.push({
        template: ft.template,
        category: ft.category,
        grams,
        macros,
        calories: calculateFoodCalories(macros),
        cost: (grams / 100) * ft.template.costPer100g,
      });
    });

    draftSlots.push({
      name: slot.name,
      mealType: slot.mealType,
      slotTargetCalories,
      slotTargetProtein,
      slotTargetFat,
      slotTargetCarbs,
      items,
    });
  });

  // Daily Calibration Pass: ensure the entire day hits finalTargetMacros precisely
  let dayTotalProtein = 0;
  let dayTotalFat = 0;
  let dayTotalCarbs = 0;

  draftSlots.forEach((s) => {
    s.items.forEach((it) => {
      dayTotalProtein += it.macros.protein;
      dayTotalFat += it.macros.fat;
      dayTotalCarbs += it.macros.carbs;
    });
  });

  const pScale = finalTargetMacros.protein / Math.max(1, dayTotalProtein);
  const cScale = finalTargetMacros.carbs / Math.max(1, dayTotalCarbs);
  const fScale = finalTargetMacros.fat / Math.max(1, dayTotalFat);

  const safePScale = Math.max(0.8, Math.min(1.25, pScale));
  const safeCScale = Math.max(0.8, Math.min(1.25, cScale));
  const safeFScale = Math.max(0.7, Math.min(1.3, fScale));

  // Assemble final meals with calibrated portions
  const meals: DietPlanMeal[] = [];
  let totalCalories = 0;
  const totalMacros: MacroNutrients = { protein: 0, fat: 0, carbs: 0 };
  let estimatedDailyCost = 0;

  draftSlots.forEach((slot) => {
    let mealCalories = 0;
    const mealMacros: MacroNutrients = { protein: 0, fat: 0, carbs: 0 };
    let mealCost = 0;
    const foods: DietPlanMealFood[] = [];

    slot.items.forEach((it) => {
      let finalGrams = it.grams;
      if (
        it.category === "protein" ||
        it.category === "plant_protein" ||
        it.category === "dairy"
      ) {
        finalGrams = Math.max(30, Math.round((it.grams * safePScale) / 5) * 5);
      } else if (it.category === "grain") {
        finalGrams = Math.max(30, Math.round((it.grams * safeCScale) / 5) * 5);
      } else if (it.category === "fat") {
        finalGrams = Math.max(5, Math.round((it.grams * safeFScale) / 5) * 5);
      }

      const factor = finalGrams / 100;
      const macros: MacroNutrients = {
        protein: Math.round(it.template.macrosPer100g.protein * factor * 10) / 10,
        fat: Math.round(it.template.macrosPer100g.fat * factor * 10) / 10,
        carbs: Math.round(it.template.macrosPer100g.carbs * factor * 10) / 10,
      };
      const cal = calculateFoodCalories(macros);
      const cost = (finalGrams / 100) * it.template.costPer100g;

      foods.push({
        name: it.template.name,
        grams: finalGrams,
        macros,
        calories: cal,
      });

      mealCalories += cal;
      mealMacros.protein += macros.protein;
      mealMacros.fat += macros.fat;
      mealMacros.carbs += macros.carbs;
      mealCost += cost;
    });

    estimatedDailyCost += mealCost;
    totalCalories += mealCalories;
    totalMacros.protein += mealMacros.protein;
    totalMacros.fat += mealMacros.fat;
    totalMacros.carbs += mealMacros.carbs;

    meals.push({
      id: generateId(),
      name: slot.name,
      mealType: slot.mealType,
      foods,
      totalCalories: mealCalories,
      totalMacros: {
        protein: Math.round(mealMacros.protein * 10) / 10,
        fat: Math.round(mealMacros.fat * 10) / 10,
        carbs: Math.round(mealMacros.carbs * 10) / 10,
      },
      estimatedCost: formatCurrency(mealCost, userCountry),
    });
  });

  totalMacros.protein = Math.round(totalMacros.protein * 10) / 10;
  totalMacros.fat = Math.round(totalMacros.fat * 10) / 10;
  totalMacros.carbs = Math.round(totalMacros.carbs * 10) / 10;

  const monthlyEst = Math.round(estimatedDailyCost * 30);
  const budgetTierName =
    monthlyBudget === "budget"
      ? "Budget-Friendly"
      : monthlyBudget === "premium"
      ? "Flexible / Premium"
      : monthlyBudget === "moderate"
      ? "Balanced / Moderate"
      : monthlyBudget;

  const costSavingTips = [
    `Emphasize regional ${culinaryMeta.label} staples to optimize nutrient density per grocery dollar.`,
    "Buy whole grains and dried legumes in bulk for 30-40% savings per serving.",
    "Prep ingredients in batches twice weekly to eliminate unnecessary food waste.",
    isBudgetLow
      ? "Incorporate seasonal vegetables and local market produce to minimize costs."
      : "Freeze extra portions immediately to preserve optimal freshness and vitamins.",
  ];

  const goalBadgeName =
    userGoal === "lose"
      ? "Fat Loss & Cutting"
      : userGoal === "gain"
      ? "Muscle Hypertrophy & Bulking"
      : "Metabolic Maintenance";

  const goalSummary =
    userGoal === "lose"
      ? `Caloric deficit with high protein (${finalTargetMacros.protein}g) to maximize fat reduction while preserving lean muscle mass.`
      : userGoal === "gain"
      ? `Anabolic surplus with high complex carbs (${finalTargetMacros.carbs}g) and optimal protein (${finalTargetMacros.protein}g) to fuel hypertrophy.`
      : `Balanced energy and macronutrients (${finalTargetMacros.protein}g P / ${finalTargetMacros.carbs}g C / ${finalTargetMacros.fat}g F) for body recomposition.`;

  const dietaryLabel = getDietaryPreferenceLabel(dietaryPreference);

  return {
    id: generateId(),
    createdAt: Date.now(),
    dietaryPreference,
    culinaryPreference: resolvedCulinary,
    allergies,
    monthlyBudget: typeof monthlyBudget === "string" ? monthlyBudget : budgetTierName,
    goal: userGoal,
    targetMacros: finalTargetMacros,
    meals,
    totalCalories,
    totalMacros,
    notes: `${goalBadgeName}: ${goalSummary} Tailored for ${dietaryLabel} lifestyle with authentic ${culinaryMeta.label} staples (~${formatCurrency(estimatedDailyCost, userCountry)} / day).`,
    budgetAnalysis: {
      estimatedMonthlyTotal: `~${formatCurrency(monthlyEst, userCountry)} / mo`,
      budgetTier: budgetTierName,
      costSavingTips,
    },
  };
}

/**
 * Main export: generates a meal plan either from the local AI server if running,
 * or using the local nutritional optimization engine.
 */
export async function generatePersonalizedMealPlan(
  options: MealPlanOptions
): Promise<DietPlan> {
  const {
    dietaryPreference = "none",
    culinaryPreference,
    allergies = [],
    monthlyBudget = "moderate",
    mealsPerDay = 3,
    targetCalories = 2000,
    targetMacros,
    profile,
  } = options;

  const userGoal = profile?.goal ?? "maintain";
  const finalTargetMacros: MacroNutrients = targetMacros ?? (
    userGoal === "lose"
      ? {
          protein: Math.round((targetCalories * 0.32) / 4),
          fat: Math.round((targetCalories * 0.22) / 9),
          carbs: Math.round((targetCalories * 0.46) / 4),
        }
      : userGoal === "gain"
      ? {
          protein: Math.round((targetCalories * 0.25) / 4),
          fat: Math.round((targetCalories * 0.25) / 9),
          carbs: Math.round((targetCalories * 0.50) / 4),
        }
      : {
          protein: Math.round((targetCalories * 0.28) / 4),
          fat: Math.round((targetCalories * 0.24) / 9),
          carbs: Math.round((targetCalories * 0.48) / 4),
        }
  );

  const userCountry = profile?.country;
  const localeInfo = getUserLocaleInfo(userCountry);

  // 1. Attempt server generation if server is reachable
  try {
    const serverResult = await generateDietPlanFromServer({
      profile: profile ?? {
        measurementSystem: localeInfo.measurementSystem,
        sex: "male",
        birthDate: Date.now() - 25 * 365 * 24 * 3600 * 1000,
        height: 1.75,
        weight: 75,
        activityLevel: "moderately_active",
        goal: userGoal,
        targetWeight: 75,
        weightChangeRate: 0.5,
        dietaryPreference,
        culinaryPreference,
        allergies,
        monthlyBudget,
      },
      targetCalories,
      targetMacros: finalTargetMacros,
      goal: userGoal,
      mealsPerDay,
      dietaryPreference,
      allergies,
      monthlyBudget,
      currencySymbol: localeInfo.currencySymbol,
      isIndianRegion: localeInfo.isIndianRegion,
    });

    if (serverResult?.meals && serverResult.meals.length > 0) {
      const budgetTierName =
        monthlyBudget === "budget"
          ? "Budget-Friendly"
          : monthlyBudget === "premium"
          ? "Flexible / Premium"
          : monthlyBudget === "moderate"
          ? "Balanced / Moderate"
          : monthlyBudget;

      const fallbackMonthlyAmount =
        monthlyBudget === "budget"
          ? localeInfo.isIndianRegion ? 3500 : 150
          : monthlyBudget === "premium"
          ? localeInfo.isIndianRegion ? 15000 : 500
          : localeInfo.isIndianRegion ? 7500 : 300;

      const normalizedMeals: DietPlanMeal[] = serverResult.meals.map((meal) => {
        let p = meal.totalMacros?.protein ?? 0;
        let f = meal.totalMacros?.fat ?? 0;
        let c = meal.totalMacros?.carbs ?? 0;
        if ((!meal.totalMacros || (p === 0 && f === 0 && c === 0)) && meal.foods) {
          meal.foods.forEach((food) => {
            p += food.macros?.protein ?? 0;
            f += food.macros?.fat ?? 0;
            c += food.macros?.carbs ?? 0;
          });
        }
        return {
          ...meal,
          id: meal.id ?? generateId(),
          totalMacros: {
            protein: Math.round(p * 10) / 10,
            fat: Math.round(f * 10) / 10,
            carbs: Math.round(c * 10) / 10,
          },
        };
      });

      return {
        ...serverResult,
        id: generateId(),
        createdAt: Date.now(),
        dietaryPreference,
        culinaryPreference: culinaryPreference ?? (profile?.culinaryPreference as CulinaryPreference) ?? "auto",
        allergies,
        monthlyBudget,
        meals: normalizedMeals,
        goal: userGoal,
        targetMacros: finalTargetMacros,
        budgetAnalysis: serverResult.budgetAnalysis ?? {
          estimatedMonthlyTotal: `~${formatCurrency(fallbackMonthlyAmount, userCountry)} / mo`,
          budgetTier: budgetTierName,
          costSavingTips: [
            "Batch-cook staple grains and beans for weekly convenience.",
            "Use seasonal vegetables to minimize monthly grocery bills.",
          ],
        },
      };
    }
  } catch {
    // Server is offline, fallback to on-device engine
  }

  // 2. On-device local engine fallback
  return generateLocalMealPlan({
    ...options,
    targetMacros: finalTargetMacros,
  });
}
