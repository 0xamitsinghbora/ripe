export type FitnessGoal = 'fat_loss' | 'muscle_gain' | 'maintenance';

export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active';

export type DietPreference = 'veg' | 'egg' | 'nonveg';

export interface OnboardingProfile {
  goal: FitnessGoal | '';
  age: string;
  gender: 'male' | 'female' | '';
  weight: string;
  height: string;
  goal_weight: string;
  activityLevel: ActivityLevel | '';
  dietPreference: DietPreference | '';
  nonVegDays: string[];
  officeTiming: string;
  cookingTime: number;
  weeklyBudget: string;
  wakeTime: string;
  sleepTime: string;
}

export interface NutritionPreview {
  tdee: number;
  calorie_target: number;
  protein_g?: number;
  carbs_g?: number;
  fat_g?: number;
  weeks_to_goal?: number | null;
}

export interface UserProfile {
  user_id?: string;
  age?: number;
  gender?: string;
  weight?: number;
  height?: number;
  goal?: string;
  goal_weight?: number;
  activity_level?: string;
  dietary_pref?: string;
  nonveg_days?: string[];
  office_timing?: string;
  cooking_time_mins?: number;
  weekly_budget_inr?: number;
  wake_time?: string;
  sleep_time?: string;
  [key: string]: any;
}

export interface FoodItem {
  id?: string;
  food_id?: string;
  name?: string;
  food_name?: string;
  calories?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  fibre?: number;
  quantity_grams?: number;
  quantity_display?: string;
  quantity_unit?: string;
  quantity_value?: number;
  piece_to_grams?: number;
  serve_to_grams?: number;
  explanation?: string;
  [key: string]: any;
}

export type FoodSearchResult = FoodItem;

export interface MealPlanItem extends FoodItem {
  meal_plan_item_id?: string;
  meal_type?: string;
  meal_slot?: string;
}

export interface DayPlan {
  meals?: MealPlanItem[];
  breakfast?: MealPlanItem[];
  lunch?: MealPlanItem[];
  snack?: MealPlanItem[];
  dinner?: MealPlanItem[];
  [slot: string]: any;
}

export interface MealPlan {
  plan_exists: boolean;
  days?: Record<string, DayPlan>;
  targets?: {
    calories?: number;
    protein?: number;
    carbs?: number;
    fat?: number;
  };
  [key: string]: any;
}

export interface FoodLog {
  id?: string;
  user_id?: string;
  meal_plan_item_id?: string;
  food_id?: string;
  name?: string;
  food_name?: string;
  calories?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  status?: 'followed' | 'skipped' | 'not_followed';
  source?: 'plan' | 'custom' | 'family';
  meal_slot?: string;
  date?: string;
  quantity_display?: string;
  quantity_unit?: string;
  quantity_grams?: number;
  items?: any[];
  [key: string]: any;
}

export interface LogTotals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface FoodLogsResponse {
  logs?: FoodLog[];
  totals?: LogTotals;
  adherence?: number;
  [key: string]: any;
}

export interface RecipeIngredient {
  food_id?: string;
  name: string;
  quantity_display: string;
  quantity_unit: string;
  quantity_grams?: number;
  calories?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
}

export interface Recipe {
  id?: string;
  user_id?: string;
  name: string;
  ingredients: RecipeIngredient[];
  calories?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  [key: string]: any;
}

export interface SwapOption {
  food_id: string;
  name: string;
  food_name?: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  quantity_grams?: number;
  quantity_display?: string;
  quantity_unit?: string;
  explanation?: string;
  calorie_diff?: number;
  protein_diff?: number;
  [key: string]: any;
}
