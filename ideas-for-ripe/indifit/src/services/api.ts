import axios from 'axios';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { getIdToken } from './auth';
import {
  OnboardingProfile,
  NutritionPreview,
  UserProfile,
  MealPlan,
  FoodLogsResponse,
  FoodSearchResult,
  Recipe,
  SwapOption
} from '../types';

export const USE_LOCAL_SERVER = true;

function getApiBaseUrl(): string {
  if (!USE_LOCAL_SERVER) {
    return 'https://indifit-backend.onrender.com';
  }

  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as any).manifest2?.extra?.expoClient?.hostUri ||
    (Constants as any).manifest?.debuggerHost;

  if (hostUri) {
    const host = hostUri.split(':')[0];
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return `http://${host}:8000`;
    }
  }

  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:8000';
  }

  return 'http://localhost:8000';
}

export const API_BASE_URL = getApiBaseUrl();
console.log('>>> [IndiFit API] Initialized baseURL:', API_BASE_URL);

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json'
  }
});

api.interceptors.request.use(
  async (config: any) => {
    try {
      const token = await getIdToken();
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch (err) {
      console.log("Failed to get auth token:", err);
    }
    return config;
  },
  (error: any) => Promise.reject(error),
);

export async function submitOnboarding(
  userId: string,
  data: OnboardingProfile,
): Promise<any> {
  if (!userId) {
    throw new Error(
      "Not signed in yet — please check your connection and try again.",
    );
  }

  const payload: Record<string, any> = {
    user_id: userId,
    goal: data.goal || "muscle_gain",
    age: Number(data.age) || 25,
    gender: data.gender || null,
    weight: Number(data.weight) || 70,
    height: Number(data.height) || 170,
  };

  if (data.goal === "fat_loss" && data.goal_weight) {
    payload.goal_weight = Number(data.goal_weight);
  }

  payload.activity_level = data.activityLevel || "moderate";
  payload.dietary_pref = data.dietPreference || "veg";
  payload.nonveg_days = data.nonVegDays || [];
  payload.office_timing = data.officeTiming || "09:00-18:00";
  payload.cooking_time_mins = Number(data.cookingTime) || 30;
  payload.weekly_budget_inr = Number(data.weeklyBudget) || 2000;
  payload.wake_time = data.wakeTime || "07:00";
  payload.sleep_time = data.sleepTime || "23:00";

  try {
    const response = await api.post("/api/onboarding", payload);
    return response.data;
  } catch (error: any) {
    console.log(
      "Onboarding error:",
      JSON.stringify(error?.response?.data, null, 2),
    );
    throw error;
  }
}

export async function getNutritionPreview(
  data: Partial<OnboardingProfile>,
): Promise<NutritionPreview> {
  const payload: Record<string, any> = {
    goal: data.goal,
    age: Number(data.age),
    weight: Number(data.weight),
    height: Number(data.height),
    gender: data.gender || null,
    activity_level: data.activityLevel,
  };

  if (data.goal === "fat_loss" && data.goal_weight) {
    payload.goal_weight = Number(data.goal_weight);
  }

  const response = await api.post<NutritionPreview>(
    "/api/nutrition-preview",
    payload,
    {
      timeout: 60000,
    },
  );
  return response.data;
}

export async function getMealPlan(userId: string): Promise<MealPlan> {
  const response = await api.get<MealPlan>("/api/meal-plan", {
    params: { user_id: userId },
  });
  return response.data;
}

export async function getProfile(userId: string): Promise<UserProfile> {
  const response = await api.get<UserProfile>(`/api/profile/${userId}`);
  return response.data;
}

export async function generateMealPlan(userId: string): Promise<any> {
  const response = await api.post("/api/meal-plan/generate", {
    user_id: userId,
  });
  return response.data;
}

export async function swapMeal(
  userId: string,
  mealPlanItemId: string,
): Promise<{ options?: SwapOption[]; [key: string]: any }> {
  const response = await api.post("/api/meal-plan/swap", {
    user_id: userId,
    meal_plan_item_id: mealPlanItemId,
  });
  return response.data;
}

export interface ConfirmSwapParams {
  food_id: string;
  quantity_grams?: number;
  quantity_display?: string;
  quantity_unit?: string;
  explanation?: string;
}

export async function confirmSwap(
  userId: string,
  mealPlanItemId: string,
  params: ConfirmSwapParams,
): Promise<any> {
  const payload = {
    user_id: userId,
    meal_plan_item_id: mealPlanItemId,
    food_id: params.food_id,
    quantity_grams: params.quantity_grams,
    quantity_display: params.quantity_display,
    quantity_unit: params.quantity_unit,
    explanation: params.explanation || "Swapped by user",
  };
  const response = await api.post("/api/meal-plan/swap/confirm", payload);
  return response.data;
}

export async function logMeal(
  userId: string,
  logData: Record<string, any>,
): Promise<any> {
  const payload = {
    user_id: userId,
    ...logData,
  };
  const response = await api.post("/api/log-meal", payload);
  return response.data;
}

export async function requestFood(
  userId: string,
  foodName: string,
  note?: string | null,
): Promise<any> {
  const payload = {
    user_id: userId,
    food_name: foodName,
    note: note || null,
  };
  const response = await api.post("/api/food-requests", payload);
  return response.data;
}

export async function getFoodLogs(
  userId: string,
  date: string,
): Promise<FoodLogsResponse> {
  const response = await api.get<FoodLogsResponse>("/api/food-logs", {
    params: { user_id: userId, date },
  });
  return response.data;
}

export async function searchFoods(query: string): Promise<FoodSearchResult[]> {
  console.log("[searchFoods] Searching for:", query);
  try {
    const response = await api.get<FoodSearchResult[]>("/api/foods/search", {
      params: { q: query },
    });
    console.log(
      "[searchFoods] Response:",
      JSON.stringify(response.data).slice(0, 300),
    );
    return response.data;
  } catch (error: any) {
    console.log(
      "[searchFoods] Error:",
      error?.response?.status,
      JSON.stringify(error?.response?.data),
    );
    throw error;
  }
}

export async function getShoppingList(userId: string): Promise<any> {
  const response = await api.get("/api/shopping-list", {
    params: { user_id: userId },
  });
  return response.data;
}

export async function getRecipes(userId: string): Promise<Recipe[]> {
  const response = await api.get<Recipe[]>("/api/recipes", {
    params: { user_id: userId },
  });
  return response.data;
}

export async function createRecipe(
  userId: string,
  name: string,
  ingredients: any[],
): Promise<Recipe> {
  const payload = {
    user_id: userId,
    name,
    ingredients,
  };
  const response = await api.post<Recipe>("/api/recipes", payload);
  return response.data;
}

export async function updateRecipe(
  recipeId: string,
  userId: string,
  data: Partial<Recipe>,
): Promise<Recipe> {
  const response = await api.put<Recipe>(`/api/recipes/${recipeId}`, data, {
    params: { user_id: userId },
  });
  return response.data;
}

export async function deleteRecipe(
  recipeId: string,
  userId: string,
): Promise<any> {
  const response = await api.delete(`/api/recipes/${recipeId}`, {
    params: { user_id: userId },
  });
  return response.data;
}

export async function markOwned(
  userId: string,
  foodIds: string[],
): Promise<any> {
  const response = await api.post("/api/shopping-list/mark-owned", {
    user_id: userId,
    food_ids: foodIds,
  });
  return response.data;
}

export async function deleteFoodLog(
  logId: string,
  userId: string,
): Promise<any> {
  const response = await api.delete(`/api/food-logs/${logId}`, {
    params: { user_id: userId },
  });
  return response.data;
}

export default api;
