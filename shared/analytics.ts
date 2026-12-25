import type { Profile, SkinConcern, WeightUnit } from "./domain";
import type { SkuId } from "./pricing/catalog";

export type AnalyticsPrimitive = string | number | boolean | null;

export type MealLogMethod =
  | "photo"
  | "photo_on_device"
  | "description"
  | "manual"
  | "barcode"
  | "label"
  | "recipe"
  | "quick_food"
  | "copied"
  | "plan";

export type AuthProviderName = "apple" | "google" | "email_otp";

export type AnalyticsEventMap = {
  // Onboarding & Funnel
  onboarding_started: { step_count: number };
  onboarding_step_viewed: { step_index: number; step_name?: string };
  onboarding_completed: {
    goal: string;
    diet: string;
    country?: string;
    measurement_system?: string;
    activity_level?: string;
    weekly_workouts?: string;
    target_calories: number;
    target_protein_g: number;
  };

  // Auth & Account
  auth_started: { provider: AuthProviderName };
  auth_succeeded: {
    provider: AuthProviderName;
    sync_result: "restored" | "backed_up" | "skipped";
    region?: string;
  };
  auth_failed: { provider: AuthProviderName; error_code?: string };
  auth_signed_out: { reason: "user" | "session_expired" | "reset" };
  user_signed_up: { region?: string };
  account_deleted: { source: "client" | "server" };
  cloud_sync_completed: {
    direction: "push" | "pull" | "sign_in";
    result: string;
  };

  // Meals & Nutrition
  meal_logged: {
    method: MealLogMethod;
    meal_type?: string;
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    item_count: number;
    is_first_meal: boolean;
  };
  first_food_log: {
    method: MealLogMethod;
    meal_type?: string;
    calories: number;
    protein_g: number;
  };
  meal_corrected: { method: string; has_photo: boolean };
  meal_reidentified: { selected_label: string };
  meal_deleted: { meal_type?: string };
  water_logged: {
    amount_ml: number;
    total_ml: number;
    target_ml: number;
    goal_reached: boolean;
    source: "home_quick" | "home_sheet" | "add_tab" | "capture_bar";
  };
  bodyweight_logged: { unit: WeightUnit | "kg"; source: "manual" | "health_connect"; count?: number };

  // Food & Product Scanning
  product_scanned: {
    kind: "barcode" | "label";
    verdict_grade?: string;
    has_swaps: boolean;
    requires_auth?: boolean;
  };
  food_reported: { issue: string; source: string };
  food_requested: { has_note: boolean };

  // Plans & Recipes
  meal_plan_generated: {
    diet: string;
    meals_per_day: number;
    budget_tier: string;
    weekend_banking: boolean;
    ramzan_mode: boolean;
    is_regenerate: boolean;
  };
  plan_generation_failed: { kind: "meal" | "workout" };
  meal_swapped: { meal_type?: string };
  craving_recipe_generated: {
    mode: "craving" | "import";
    source: string;
    is_pro_gated: boolean;
  };
  recipe_saved: { source: string };
  recipe_rated: { rating: number };
  batch_prep_generated: { meal_count: number; total_minutes: number };

  // Workouts & Coach
  workout_plan_generated: {
    focus: string;
    fitness_level: string;
    days_per_week: string;
    session_minutes: number;
    is_regenerate: boolean;
  };
  workout_started: { from_routine: boolean; exercise_count: number };
  workout_completed: {
    duration_seconds: number;
    total_sets: number;
    total_reps: number;
    volume_kg: number;
    pr_count: number;
    method: "live" | "voice";
  };
  workout_cancelled: { duration_seconds: number; had_logged_sets: boolean };
  voice_workout_parsed: {
    method: "deterministic" | "ai" | "offline_fallback";
    exercise_count: number;
  };
  coach_asked: {
    status: "answered" | "auth_required" | "quota_gated" | "error";
    error_code?: string;
  };
  skin_concerns_set: {
    count: number;
    concerns: SkinConcern[];
  };
  skin_routine_step_logged: {
    period: "am" | "pm";
    step_kind: string;
    completed: boolean;
    completed_count: number;
    total_count: number;
  };
  skin_product_scanned: {
    method: "rules" | "ocr_plus_rules";
    recognized_count: number;
    caution_level: "low" | "moderate" | "high";
    has_maternity_flag: boolean;
    has_conflict: boolean;
  };
  skin_reaction_logged: {
    kind: "stinging" | "dryness" | "breakout" | "redness";
    paused_active: string | null;
  };
  skin_photo_checked: {
    photo_quality: "ok" | "dark" | "blurry" | "no_face" | "occluded";
    escalate_to_derm: boolean;
  };

  // Health Connect & Fitness OS
  health_connect_attempted: {
    result: "connected" | "denied" | "unavailable" | "needs_update";
  };
  health_connect_connected: { platform: string };
  health_connect_disconnected: Record<string, never>;
  daily_input_logged: {
    source: "manual" | "health_connect";
    has_steps: boolean;
    has_sleep: boolean;
    has_stress: boolean;
  };
  health_marker_logged: {
    key: string;
    group: "blood" | "cardio";
  };
  weekly_summary_viewed: {
    weeks_with_data: number;
  };
  fitness_target_updated: {
    target: "steps" | "sleep";
    feedback: "too_high" | "easy";
  };

  // Paywall, Billing & Revenue
  paywall_viewed: {
    reason?: string;
    feature?: string;
    country_code: string;
    is_tier3: boolean;
    is_paid: boolean;
  };
  paywall_plan_selected: {
    sku_id: SkuId;
    kind: string;
    period: string;
    price_amount: number;
    currency: string;
  };
  checkout_started: {
    sku_id: SkuId;
    channel: "native_iap" | "web_checkout";
    country_code: string;
  };
  checkout_completed: {
    sku_id: SkuId;
    channel: "native_iap" | "web_checkout";
    status: "purchased" | "opened_web_checkout" | "cancelled" | "auth_required" | "unavailable";
  };
  checkout_session_created: {
    provider: "stripe" | "razorpay";
    sku_id: SkuId;
    country_code: string;
  };
  purchases_restored: { is_paid: boolean };
  quota_limit_hit: { endpoint: string; tier: string; limit: number };
  trial_started: { source: string; product_id: string };
  trial_converted: { source: string; product_id: string };
  subscription_activated: { source: string; product_id: string; status: string };
  subscription_renewed: { source: string; product_id: string };
  subscription_billing_issue: { source: string; product_id: string };
  subscription_canceled: { source: string; product_id: string };
  subscription_expired: { source: string; product_id: string };

  // App Lifecycle & Reliability
  analytics_opt_out_changed: { opted_out: boolean };
  app_data_reset: Record<string, never>;
  screen_error_caught: { boundary: "app" | "screen" };
  ota_update_fetched: Record<string, never>;

  // Server AI Telemetry
  ai_call_completed: {
    endpoint: string;
    model: string;
    input_tokens: number;
    output_tokens: number;
    thinking_tokens: number;
  };
  ai_call_failed: { endpoint: string; model: string; error_code: string };
  meal_correction_submitted: { method: string; has_photo: boolean };

  // Remote MCP Plugin
  mcp_connected: { client_id: string; source_host: string };
  mcp_tool_called: { tool: string; source_host: string; mode: string };
  mcp_onboarding_started: { source_host: string };
  mcp_onboarding_completed: { source_host: string; goal: string; diet: string; region: string };
  mcp_plan_generated: { source_host: string; duration_days: number; preview_only: boolean; trial_days: number };
  mcp_open_page_viewed: { section: string; device: string; source_host: string };
  mcp_store_clicked: { platform: "ios" | "android" | "deep_link"; section: string; source_host: string };
  mcp_checkout_created: { provider?: string; sku_id?: string; source_host: string };
};

export type AnalyticsEventName = keyof AnalyticsEventMap;

const SENSITIVE_KEY_PATTERN =
  /^(email|password|token|otp|secret|authorization|cookie|photo_?uri|transcript|description|question|raw_?text)$/i;
const MAX_STRING_LEN = 200;

function sanitizeValue(value: unknown): AnalyticsPrimitive | AnalyticsPrimitive[] | undefined {
  if (value === undefined) return undefined;
  if (value === null || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value === "string") {
    return value.length > MAX_STRING_LEN ? value.slice(0, MAX_STRING_LEN) : value;
  }
  if (Array.isArray(value)) {
    const out: AnalyticsPrimitive[] = [];
    for (const item of value.slice(0, 20)) {
      const cleaned = sanitizeValue(item);
      if (cleaned !== undefined && !Array.isArray(cleaned)) {
        out.push(cleaned);
      }
    }
    return out;
  }
  return undefined;
}

/**
 * Strips `undefined`, non-finite numbers, nested objects, and sensitive PII keys
 * from an event property bag before sending it to PostHog.
 */
export function sanitizeEventProperties(
  props: Record<string, unknown> | undefined,
): Record<string, AnalyticsPrimitive | AnalyticsPrimitive[]> {
  if (!props) return {};
  const cleaned: Record<string, AnalyticsPrimitive | AnalyticsPrimitive[]> = {};
  for (const [key, raw] of Object.entries(props)) {
    if (!key || SENSITIVE_KEY_PATTERN.test(key)) continue;
    const val = sanitizeValue(raw);
    if (val !== undefined) {
      cleaned[key] = val;
    }
  }
  return cleaned;
}

/**
 * Sanitizes Expo Router search/route params before attaching them to `$screen` events,
 * avoiding leaking local file URIs, OAuth codes, or user emails.
 */
export function sanitizeScreenParams(
  params: Record<string, string | string[] | undefined> | undefined,
): Record<string, string | string[]> {
  if (!params) return {};
  const out: Record<string, string | string[]> = {};
  for (const [key, value] of Object.entries(params)) {
    if (!value || SENSITIVE_KEY_PATTERN.test(key)) continue;
    if (key === "code" || key === "mealId") continue;
    if (Array.isArray(value)) {
      const arr = value.filter((v) => typeof v === "string" && v.length > 0).slice(0, 10);
      if (arr.length > 0) out[key] = arr.map((v) => v.slice(0, 100));
    } else if (typeof value === "string" && value.length > 0) {
      out[key] = value.slice(0, 100);
    }
  }
  return out;
}

/** Normalizes an Expo Router pathname into a clean, consistent PostHog screen name. */
export function normalizeScreenName(pathname: string): string {
  const trimmed = pathname.trim().replace(/^\/+|\/+$/g, "");
  if (!trimmed) return "root";
  return trimmed;
}

export type EntitlementSummary = {
  isPaid: boolean;
  plan: string | null;
  status: string;
  source?: string | null;
};

/**
 * Builds non-PII person properties for `posthog.identify` / `$set`.
 */
export function buildPersonProperties(params: {
  profile?: Profile;
  entitlement?: EntitlementSummary;
  platform?: string;
  appVersion?: string | null;
  region?: string;
}): Record<string, AnalyticsPrimitive> {
  const { profile, entitlement, platform, appVersion, region } = params;
  const data = profile?.data;
  const out: Record<string, AnalyticsPrimitive> = {};

  if (platform) out.platform = platform;
  if (appVersion) out.app_version = appVersion;
  if (profile) out.onboarding_completed = profile.hasCompletedOnboarding;
  if (data?.goal) out.goal = data.goal;
  if (data?.dietaryPreference) out.dietary_preference = data.dietaryPreference;
  if (data?.measurementSystem) out.measurement_system = data.measurementSystem;
  if (data?.activityLevel) out.activity_level = data.activityLevel;
  if (data?.trainingFocus) out.training_focus = data.trainingFocus;
  const country = region ?? data?.country;
  if (country) out.country = country.toUpperCase();

  if (entitlement) {
    out.is_paid = entitlement.isPaid;
    out.subscription_status = entitlement.status;
    if (entitlement.plan) out.plan = entitlement.plan;
    if (entitlement.source) out.billing_source = entitlement.source;
  }

  return out;
}
