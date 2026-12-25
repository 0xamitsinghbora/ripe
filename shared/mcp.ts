import type { MealType } from "./domain";

/** OAuth 2.1 scopes supported by Ripe's remote MCP server. */
export const MCP_SCOPES = [
  "nutrition:read",
  "nutrition:write",
  "plans:read",
  "billing:checkout",
] as const;

export type McpScope = (typeof MCP_SCOPES)[number];

/** Access mode controlling free-tier teaser access on `/mcp`. */
export const MCP_ACCESS_MODES = ["trial_21d", "freemium_funnel", "pro_only"] as const;
export type McpAccessMode = (typeof MCP_ACCESS_MODES)[number];

/** Core MCP tool identifiers exposed over Streamable HTTP (`/mcp`). */
export const MCP_TOOL_NAMES = [
  "mcp_onboarding",
  "get_21_day_plan",
  "get_today_summary",
  "lookup_barcode",
  "check_meal_feasibility",
  "log_meal_structured",
  "log_workout_structured",
  "swap_meal",
  "get_nutrition_recalibration",
  "ask_ripe_coach",
  "get_meal_recipe",
  "get_upgrade_checkout",
] as const;

export type McpToolName = (typeof MCP_TOOL_NAMES)[number];

export type McpSourceHost = "chatgpt" | "gemini" | "claude" | "other";

export type McpInboxKind = "meal_log" | "workout_log";

export type McpMealLogItemPayload = {
  name: string;
  grams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
};

export type McpMealLogPayload = {
  name: string;
  mealType?: MealType;
  loggedAt: number; // epoch ms
  items: McpMealLogItemPayload[];
  notes?: string;
};

export type McpWorkoutSetPayload = {
  reps: number;
  weightKg: number;
  type?: "normal" | "warmup" | "dropset" | "failure";
  rpe?: number;
};

export type McpWorkoutExercisePayload = {
  exerciseName: string;
  muscleGroup?: string;
  equipment?: string;
  sets: McpWorkoutSetPayload[];
};

export type McpWorkoutLogPayload = {
  title: string;
  startedAt: number; // epoch ms
  durationSeconds?: number;
  rpe?: number;
  notes?: string;
  exercises: McpWorkoutExercisePayload[];
};

export type McpInboxItem =
  | {
      id: string;
      kind: "meal_log";
      idempotencyKey: string;
      sourceHost: McpSourceHost | null;
      status: "pending" | "applied";
      payload: McpMealLogPayload;
      createdAt: string;
    }
  | {
      id: string;
      kind: "workout_log";
      idempotencyKey: string;
      sourceHost: McpSourceHost | null;
      status: "pending" | "applied";
      payload: McpWorkoutLogPayload;
      createdAt: string;
    };

export type McpInboxResponse = {
  items: McpInboxItem[];
};

export type McpInboxAckRequest = {
  ids: string[];
};

export type McpInboxAckResponse = {
  acknowledged: number;
};

/** Returned by Pro-gated MCP tools when a non-Pro user hits the paywall. */
export type McpUpgradeRequired = {
  upgradeRequired: true;
  feature: string;
  message: string;
  alreadySubscribed?: false;
  checkoutUrl?: string;
  provider?: "stripe" | "razorpay";
  skuId?: string;
  expiresAt?: string;
};

/** Returned when an already-subscribed user asks for checkout (prevents double-billing). */
export type McpAlreadySubscribed = {
  upgradeRequired: false;
  alreadySubscribed: true;
  source: string | null;
  status: string;
  plan: string | null;
  expiresAt: string | null;
  message: string;
};

/** Neutral mobile app download/sync CTA included in onboarding, plan, and paywall responses. */
export type McpAppCta = {
  message: string;
  openAppUrl: string;
  openPlanUrl: string;
  markdownLink: string;
  iosUrl?: string;
  androidUrl?: string;
};

/** Durable 21-day free companion trial state. */
export type McpTrialStatus = {
  active: boolean;
  expired: boolean;
  dayNumber: number;
  daysRemaining: number;
  totalDays: number;
  startedAt: string;
  endsAt: string;
};
