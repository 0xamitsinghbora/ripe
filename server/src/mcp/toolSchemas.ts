import { eq } from "drizzle-orm";
import { z } from "zod";
import { MEAL_SWAP_PREFERENCES } from "../../../shared/api";
import {
  GOAL_TYPES_SAFE,
  WORKOUT_EQUIPMENT,
} from "./schemaConstants";
import { DIETARY_PREFERENCES } from "../../../shared/plans";
import type { McpScope, McpSourceHost } from "../../../shared/mcp";
import type { Ai } from "../ai/model";
import type { AuthSessionUser } from "../auth/auth";
import type { Db } from "../db/client";
import { user as userTable } from "../db/schema";
import type { RecipeLibrary } from "../plans/recipes/recipeLibrary";
import type { ServerAnalytics } from "../services/analytics";
import type { BillingProviderConfig } from "../services/billing";
import { getUserEntitlement } from "../services/entitlements";
import type { FoodService } from "../services/foods";
import type { RecipeService } from "../services/recipes";
import type { ValkeyClient } from "../services/valkey";
import type { McpConfig } from "./config";
import { buildUpgradeOrSubscribedPayload } from "./toolHelpers";

export type McpToolDeps = {
  db: Db;
  valkey?: ValkeyClient | null;
  foods: FoodService;
  ai: Ai;
  recipes: RecipeService;
  recipeLibrary?: RecipeLibrary;
  billing?: BillingProviderConfig;
  billingFetch?: typeof fetch;
  analytics?: ServerAnalytics;
  config: McpConfig;
  resendApiKey?: string;
  emailFrom?: string;
  beforeAiCallForUser: (user: AuthSessionUser, endpoint: string) => Promise<void>;
};

export type McpToolContext = {
  user: AuthSessionUser;
  scopes: McpScope[];
  sourceHost: McpSourceHost;
};

export type McpToolResult = {
  isError?: boolean;
  data: Record<string, unknown>;
};

const MCP_MEAL_TYPES = [
  "breakfast",
  "lunch",
  "dinner",
  "snack",
  "pre_workout",
  "post_workout",
] as const;

export async function loadAuthSessionUser(db: Db, userId: string): Promise<AuthSessionUser | null> {
  const rows = await db
    .select({
      id: userTable.id,
      email: userTable.email,
      name: userTable.name,
      region: userTable.region,
      createdAt: userTable.createdAt,
    })
    .from(userTable)
    .where(eq(userTable.id, userId))
    .limit(1);
  return rows.at(0) ?? null;
}

export function hasScope(ctx: McpToolContext, required: McpScope): boolean {
  return ctx.scopes.includes(required);
}

export function scopeError(required: McpScope): McpToolResult {
  return {
    isError: true,
    data: {
      error: "insufficient_scope",
      requiredScope: required,
      message: `Reconnect Ripe and grant '${required}' permission to use this tool.`,
    },
  };
}

export async function isProUser(deps: McpToolDeps, userId: string): Promise<boolean> {
  const ent = await getUserEntitlement(deps.db, deps.valkey, userId);
  return ent.isPaid;
}

export async function requireProOrUpgrade(
  deps: McpToolDeps,
  ctx: McpToolContext,
  feature: string,
  message: string,
  returnTo?: string,
): Promise<McpToolResult | null> {
  if (await isProUser(deps, ctx.user.id)) return null;
  const payload = await buildUpgradeOrSubscribedPayload({
    db: deps.db,
    valkey: deps.valkey,
    user: ctx.user,
    feature,
    message,
    hasCheckoutScope: hasScope(ctx, "billing:checkout"),
    returnTo,
    config: deps.config,
    billing: deps.billing,
    billingFetch: deps.billingFetch,
  });
  return { data: payload };
}

/** Tool schemas exported for both McpServer registration and direct unit tests. */
export const McpToolSchemas = {
  mcp_onboarding: z.object({
    sex: z.enum(["male", "female"]).optional(),
    age: z.number().int().min(13).max(100).optional(),
    heightCm: z.number().min(100).max(250).optional(),
    weightKg: z.number().min(30).max(300).optional(),
    targetWeightKg: z.number().min(30).max(300).optional(),
    goal: z.enum(GOAL_TYPES_SAFE).optional(),
    dietaryPreference: z.enum(DIETARY_PREFERENCES).optional(),
    allergies: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
    monthlyBudget: z.string().trim().min(1).max(40).optional(),
    daysPerWeek: z.number().int().min(0).max(7).optional(),
    fitnessLevel: z.enum(["beginner", "intermediate", "advanced"]).optional(),
    equipment: z.array(z.enum(WORKOUT_EQUIPMENT)).max(WORKOUT_EQUIPMENT.length).optional(),
    isIndianRegion: z.boolean().optional(),
  }),
  get_21_day_plan: z.object({
    fitnessLevel: z.enum(["beginner", "intermediate", "advanced"]).optional(),
    variant: z.number().int().min(0).max(100).optional(),
  }),
  get_today_summary: z.object({
    includeTrends: z.boolean().optional(),
  }),
  lookup_barcode: z.object({
    code: z.string().trim().regex(/^\d{8,14}$/, "Barcode must be 8-14 digits"),
  }),
  check_meal_feasibility: z.object({
    dietaryPreference: z.enum(DIETARY_PREFERENCES),
    monthlyBudget: z.string().trim().min(1).max(40),
    countryCode: z.string().trim().min(2).max(3).optional(),
    currencySymbol: z.string().trim().min(1).max(8).optional(),
    isIndianRegion: z.boolean().optional(),
    targetCalories: z.number().min(800).max(8000).optional(),
    targetProteinG: z.number().min(20).max(400).optional(),
    allergies: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
    avoidFoods: z.array(z.string().trim().min(1).max(120)).max(50).optional(),
  }),
  log_meal_structured: z.object({
    idempotencyKey: z.string().trim().min(4).max(128).optional(),
    name: z.string().trim().min(1).max(160),
    mealType: z.enum(MCP_MEAL_TYPES).optional(),
    loggedAt: z.number().int().positive().optional(),
    notes: z.string().trim().max(200).optional(),
    items: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(120),
          grams: z.number().positive().max(3000),
          calories: z.number().nonnegative().max(5000),
          protein: z.number().nonnegative().max(300),
          carbs: z.number().nonnegative().max(600),
          fat: z.number().nonnegative().max(300),
          fiber: z.number().nonnegative().max(150).optional(),
        }),
      )
      .min(1)
      .max(25),
  }),
  log_workout_structured: z.object({
    idempotencyKey: z.string().trim().min(4).max(128).optional(),
    title: z.string().trim().min(1).max(120),
    startedAt: z.number().int().positive().optional(),
    durationSeconds: z.number().int().nonnegative().max(28_800).optional(),
    rpe: z.number().min(1).max(10).optional(),
    notes: z.string().trim().max(200).optional(),
    exercises: z
      .array(
        z.object({
          exerciseName: z.string().trim().min(1).max(120),
          muscleGroup: z.string().trim().max(60).optional(),
          equipment: z.string().trim().max(60).optional(),
          sets: z
            .array(
              z.object({
                reps: z.number().int().positive().max(500),
                weightKg: z.number().nonnegative().max(1000),
                type: z.enum(["normal", "warmup", "dropset", "failure"]).optional(),
                rpe: z.number().min(1).max(10).optional(),
              }),
            )
            .min(1)
            .max(20),
        }),
      )
      .min(1)
      .max(30),
  }),
  swap_meal: z.object({
    dietaryPreference: z.enum(DIETARY_PREFERENCES),
    monthlyBudget: z.string().trim().min(1).max(40),
    isIndianRegion: z.boolean().default(true),
    currencySymbol: z.string().trim().min(1).max(8).optional(),
    allergies: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
    mealName: z.string().trim().min(1).max(200),
    totalCalories: z.number().positive().max(5000),
    foods: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(120),
          grams: z.number().positive().max(3000),
          protein: z.number().nonnegative().max(300),
          carbs: z.number().nonnegative().max(600),
          fat: z.number().nonnegative().max(300),
        }),
      )
      .min(1)
      .max(20),
    slotIndex: z.number().int().min(0).max(7).default(1),
    mealsPerDay: z.number().int().min(1).max(8).default(3),
    preference: z.enum(MEAL_SWAP_PREFERENCES).optional(),
  }),
  get_nutrition_recalibration: z.object({
    returnTo: z.string().trim().max(500).optional(),
  }),
  ask_ripe_coach: z.object({
    question: z.string().trim().min(2).max(500),
    returnTo: z.string().trim().max(500).optional(),
  }),
  get_meal_recipe: z.object({
    mealName: z.string().trim().min(1).max(200),
    foods: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(120),
          grams: z.number().positive().max(3000),
        }),
      )
      .min(1)
      .max(20),
    dietaryPreference: z.enum(DIETARY_PREFERENCES),
    allergies: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
    returnTo: z.string().trim().max(500).optional(),
  }),
  get_upgrade_checkout: z.object({
    returnTo: z.string().trim().max(500).optional(),
  }),
} as const;
