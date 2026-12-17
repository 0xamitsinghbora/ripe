import type { MealPlanRequest, MealSwapRequest, WorkoutPlanRequest } from "@/shared/api";
import { round1 } from "@/shared/math";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";
import type { DietPlan, DietPlanMeal, DietPlanMealFood, WorkoutPlan } from "@/shared/plans";
import * as api from "../api/client";
import generateId from "../db/id";
import { getActiveMealPlan } from "../db/repositories/mealPlanRepository";
import { getActiveWorkoutPlan } from "../db/repositories/workoutPlanRepository";
import { withDeviceFallback } from "./deviceFallback";

function scaleFood(food: DietPlanMealFood, scale: number): DietPlanMealFood {
  const grams = Math.max(5, Math.round((food.grams * scale) / 5) * 5);
  const k = food.grams > 0 ? grams / food.grams : 1;
  const macros = {
    protein: round1(food.macros.protein * k),
    carbs: round1(food.macros.carbs * k),
    fat: round1(food.macros.fat * k),
  };
  return {
    ...food,
    grams,
    macros,
    calories: Math.round((food.calories ?? macrosToKcal(food.macros)) * k),
    ...(food.fiber !== undefined ? { fiber: round1(food.fiber * k) } : {}),
  };
}

/**
 * Minimal offline fallback when the server is unreachable: scales the user's
 * cached active meal plan to the new calorie target, or returns a basic 1-day
 * starter template so the UI remains usable offline without shipping the full
 * meal engine or food catalog in the mobile binary.
 */
function basicOfflineMealPlan(request: MealPlanRequest): DietPlan {
  const targetKcal = Math.max(1000, Math.round(request.targetCalories ?? 2000));
  const cached = getActiveMealPlan();
  if (cached && cached.days.length > 0 && request.fast !== "fasting") {
    const baseKcal = cached.days[0]?.totalCalories || targetKcal;
    const scale = Math.max(0.6, Math.min(1.6, targetKcal / baseKcal));
    const days = (request.days === 1 ? cached.days.slice(0, 1) : cached.days).map((day) => {
      const meals = day.meals.map((meal) => {
        const foods = meal.foods.map((f) => scaleFood(f, scale));
        const sum = (pick: (f: DietPlanMealFood) => number) => round1(foods.reduce((s, f) => s + pick(f), 0));
        return {
          ...meal,
          id: generateId(),
          foods,
          totalMacros: { protein: sum((f) => f.macros.protein), carbs: sum((f) => f.macros.carbs), fat: sum((f) => f.macros.fat) },
          totalCalories: Math.round(foods.reduce((s, f) => s + (f.calories ?? macrosToKcal(f.macros)), 0)),
        };
      });
      const sumDay = (pick: (m: DietPlanMeal) => number) => round1(meals.reduce((s, m) => s + pick(m), 0));
      return {
        meals,
        totalMacros: {
          protein: sumDay((m) => m.totalMacros?.protein ?? 0),
          carbs: sumDay((m) => m.totalMacros?.carbs ?? 0),
          fat: sumDay((m) => m.totalMacros?.fat ?? 0),
        },
        totalCalories: Math.round(meals.reduce((s, m) => s + m.totalCalories, 0)),
      };
    });
    return {
      ...cached,
      id: generateId(),
      createdAt: Date.now(),
      days,
      notes: "Offline estimate scaled from your saved plan. Reconnect to generate a fresh personalized plan.",
    };
  }

  const ratio = targetKcal / 1800;
  const breakfast: DietPlanMeal = {
    id: generateId(),
    name: "Oats & Curd Bowl",
    mealType: "breakfast",
    foods: [
      scaleFood({ name: "Rolled Oats", grams: 60, macros: { protein: 8, fat: 4, carbs: 40 } }, ratio),
      scaleFood({ name: "Plain Curd", grams: 150, macros: { protein: 6, fat: 5, carbs: 7 } }, ratio),
    ],
    totalCalories: Math.round(420 * ratio),
    totalMacros: { protein: round1(14 * ratio), fat: round1(9 * ratio), carbs: round1(47 * ratio) },
  };
  const lunch: DietPlanMeal = {
    id: generateId(),
    name: "Dal & Rice Bowl",
    mealType: "lunch",
    foods: [
      scaleFood({ name: "Cooked Moong Dal", grams: 220, macros: { protein: 16, fat: 4, carbs: 38 } }, ratio),
      scaleFood({ name: "Steamed Rice", grams: 180, macros: { protein: 5, fat: 1, carbs: 50 } }, ratio),
    ],
    totalCalories: Math.round(690 * ratio),
    totalMacros: { protein: round1(21 * ratio), fat: round1(5 * ratio), carbs: round1(88 * ratio) },
  };
  const dinner: DietPlanMeal = {
    id: generateId(),
    name: "Paneer / Tofu & Roti",
    mealType: "dinner",
    foods: [
      scaleFood(
        request.dietaryPreference === "vegan"
          ? { name: "Tofu Bhurji", grams: 160, macros: { protein: 24, fat: 12, carbs: 5 } }
          : { name: "Paneer Bhurji", grams: 140, macros: { protein: 24, fat: 20, carbs: 5 } },
        ratio,
      ),
      scaleFood({ name: "Whole Wheat Roti", grams: 105, macros: { protein: 9, fat: 2, carbs: 52 } }, ratio),
    ],
    totalCalories: Math.round(690 * ratio),
    totalMacros: { protein: round1(33 * ratio), fat: round1(22 * ratio), carbs: round1(57 * ratio) },
  };
  const meals = [breakfast, lunch, dinner];
  const day = {
    meals,
    totalCalories: meals.reduce((s, m) => s + m.totalCalories, 0),
    totalMacros: {
      protein: round1(meals.reduce((s, m) => s + (m.totalMacros?.protein ?? 0), 0)),
      fat: round1(meals.reduce((s, m) => s + (m.totalMacros?.fat ?? 0), 0)),
      carbs: round1(meals.reduce((s, m) => s + (m.totalMacros?.carbs ?? 0), 0)),
    },
  };
  const count = request.days === 1 ? 1 : 7;
  return {
    id: generateId(),
    createdAt: Date.now(),
    dietaryPreference: request.dietaryPreference,
    allergies: request.allergies,
    monthlyBudget: request.monthlyBudget,
    days: Array.from({ length: count }, () => ({
      ...day,
      meals: day.meals.map((m) => ({ ...m, id: generateId() })),
    })),
    notes: "Basic offline starter plan. Reconnect to generate your full personalized plan.",
  };
}

function basicOfflineMealSwaps(request: MealSwapRequest): DietPlanMeal[] {
  const cached = getActiveMealPlan();
  if (!cached) return [];
  const targetKcal = request.meal.totalCalories || 400;
  const seen = new Set<string>([request.meal.name.toLowerCase()]);
  const out: DietPlanMeal[] = [];
  for (const day of cached.days) {
    for (const candidate of day.meals) {
      const key = candidate.name.toLowerCase();
      if (seen.has(key)) continue;
      if (request.meal.mealType && candidate.mealType && candidate.mealType !== request.meal.mealType) continue;
      seen.add(key);
      const scale = candidate.totalCalories > 0 ? Math.max(0.7, Math.min(1.4, targetKcal / candidate.totalCalories)) : 1;
      const foods = candidate.foods.map((f) => scaleFood(f, scale));
      out.push({
        ...candidate,
        id: generateId(),
        foods,
        totalCalories: Math.round(foods.reduce((s, f) => s + (f.calories ?? macrosToKcal(f.macros)), 0)),
      });
      if (out.length >= 3) return out;
    }
  }
  return out;
}

function basicOfflineWorkoutPlan(request: WorkoutPlanRequest): WorkoutPlan {
  const cached = getActiveWorkoutPlan();
  if (cached && cached.days.length > 0) {
    return { ...cached, createdAt: Date.now() };
  }
  const days = Math.max(1, Math.min(6, request.daysPerWeek ?? 3));
  return {
    createdAt: Date.now(),
    days: Array.from({ length: days }, (_, idx) => ({
      name: idx % 2 === 0 ? "Full Body Foundation A" : "Full Body Foundation B",
      focus: "Full Body",
      exercises: [
        { exerciseId: "bw-squat", name: "Bodyweight Squat", sets: 3, reps: "10-12", restSeconds: 90, notes: "Controlled tempo." },
        { exerciseId: "ex-pushups", name: "Push-Ups", sets: 3, reps: "8-12", restSeconds: 90, notes: "Keep torso braced." },
        { exerciseId: "inverted-row", name: "Inverted Row", sets: 3, reps: "8-12", restSeconds: 90, notes: "Squeeze shoulder blades." },
      ],
    })),
    notes: "Basic offline plan. Reconnect to generate your personalized split.",
  };
}

/**
 * Plans are generated authoritatively on the server; when offline or unreachable,
 * the phone falls back strictly to cached plans or minimal basic templates.
 */
export function mealPlanFor(request: MealPlanRequest): Promise<DietPlan> {
  return withDeviceFallback(
    () => api.generateMealPlan(request),
    () => basicOfflineMealPlan(request),
  );
}

export function mealSwapsFor(request: MealSwapRequest): Promise<DietPlanMeal[]> {
  return withDeviceFallback(
    () => api.suggestMealSwaps(request),
    () => basicOfflineMealSwaps(request),
  );
}

export function workoutPlanFor(request: WorkoutPlanRequest): Promise<WorkoutPlan> {
  return withDeviceFallback(
    () => api.generateWorkoutPlan(request),
    () => basicOfflineWorkoutPlan(request),
  );
}
