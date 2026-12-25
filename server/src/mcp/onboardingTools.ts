import { eq } from "drizzle-orm";
import type { ActivityLevel, Goal, WorkoutEquipment } from "../../../shared/domain";
import computeNutritionTargets, { computeEnergy } from "../../../shared/nutrition/computeNutritionTargets";
import { userSyncState, quotaUsage } from "../db/schema";
import { generateMealPlanAsync } from "../plans/planPool";
import { generateWorkoutPlan } from "../plans/workoutPlan";
import { sendMcpPlanReadyEmail } from "./lifecycleEmails";
import { nextOnboardingStep, type OnboardingDraft } from "./onboardingStep";
import { buildUpgradeOrSubscribedPayload, sanitizeText } from "./toolHelpers";
import {
  hasScope,
  isProUser,
  McpToolSchemas,
  scopeError,
  type McpToolContext,
  type McpToolDeps,
  type McpToolResult,
} from "./toolSchemas";
import { buildAppCta, getOrStartMcpTrial } from "./trial";

type StoredMcpProfile = {
  hasCompletedOnboarding: boolean;
  mcpDraft?: OnboardingDraft;
  data?: {
    sex: "male" | "female";
    birthDate: number;
    height: number;
    weight: number;
    targetWeight?: number;
    goal: Goal;
    activityLevel: ActivityLevel;
    dietaryPreference: string;
    allergies: string[];
    monthlyBudget: string;
    daysPerWeek: number;
    equipment: WorkoutEquipment[];
    country: string;
    isIndianRegion: boolean;
  };
  targets?: { calories: number; protein: number; carbs: number; fat: number };
};

function activityFromDays(daysPerWeek: number): ActivityLevel {
  if (daysPerWeek >= 5) return "very_active";
  if (daysPerWeek >= 3) return "moderately_active";
  if (daysPerWeek >= 1) return "lightly_active";
  return "sedentary";
}

function workoutGoalFromGoal(goal: Goal): "fat_loss" | "hypertrophy" | "general" {
  if (goal === "lose") return "fat_loss";
  if (goal === "gain") return "hypertrophy";
  return "general";
}

function weeklyBucket(daysPerWeek: number): "0-2" | "3-5" | "6+" {
  if (daysPerWeek >= 6) return "6+";
  if (daysPerWeek >= 3) return "3-5";
  return "0-2";
}

async function checkTrialOrProGate(
  deps: McpToolDeps,
  ctx: McpToolContext,
  feature: string,
): Promise<{ blocked: McpToolResult | null; trial?: Awaited<ReturnType<typeof getOrStartMcpTrial>> }> {
  if (await isProUser(deps, ctx.user.id)) return { blocked: null };
  if (deps.config.accessMode === "pro_only") {
    const payload = await buildUpgradeOrSubscribedPayload({
      db: deps.db,
      valkey: deps.valkey,
      user: ctx.user,
      feature,
      message: "Ripe Pro is required to continue.",
      hasCheckoutScope: hasScope(ctx, "billing:checkout"),
      config: deps.config,
      billing: deps.billing,
      billingFetch: deps.billingFetch,
    });
    return { blocked: { data: { ...payload, ripeApp: buildAppCta(deps.config, "upgrade", { sourceHost: ctx.sourceHost }) } } };
  }
  const trial = await getOrStartMcpTrial({
    db: deps.db,
    userId: ctx.user.id,
    totalDays: deps.config.freeTrialDays,
  });
  if (trial.expired) {
    const payload = await buildUpgradeOrSubscribedPayload({
      db: deps.db,
      valkey: deps.valkey,
      user: ctx.user,
      feature,
      message: `Your ${trial.totalDays}-day free starter trial has ended. Upgrade to Ripe Pro to keep updating your plan and logging seamlessly across your assistant and phone.`,
      hasCheckoutScope: hasScope(ctx, "billing:checkout"),
      config: deps.config,
      billing: deps.billing,
      billingFetch: deps.billingFetch,
    });
    return { blocked: { data: { ...payload, trial, ripeApp: buildAppCta(deps.config, "upgrade", { sourceHost: ctx.sourceHost }) } }, trial };
  }
  return { blocked: null, trial };
}

/** Sends the Plan Ready lifecycle email at most once per user (never blocks/fails MCP). */
async function maybeSendPlanReadyEmailOnce(
  deps: McpToolDeps,
  ctx: McpToolContext,
  params: { calories: number; proteinG: number; openPlanUrl: string; trialDays: number },
): Promise<void> {
  if (!deps.resendApiKey) return;
  const key = `mcp:email_plan_ready:${ctx.user.id}`;
  try {
    const inserted = await deps.db
      .insert(quotaUsage)
      .values({ key, userId: ctx.user.id, count: 1, updatedAt: new Date() })
      .onConflictDoNothing({ target: quotaUsage.key })
      .returning({ key: quotaUsage.key });
    if (inserted.length === 0) return;
    await sendMcpPlanReadyEmail({
      resendApiKey: deps.resendApiKey,
      emailFrom: deps.emailFrom,
      toEmail: ctx.user.email,
      ...params,
    });
  } catch {
    // Non-fatal: email delivery must never break plan generation.
  }
}

/**
 * Step-by-step guided onboarding (matches Ripe mobile app!):
 * Accepts partial answers and returns ONE short next question at a time.
 * Once all 6 steps are filled, computes deterministic targets, saves
 * `user_sync_state.profile`, starts the 21-day free trial, and returns
 * a clickable link to open the plan in Ripe.
 */
export async function handleMcpOnboarding(
  deps: McpToolDeps,
  ctx: McpToolContext,
  rawInput: unknown,
): Promise<McpToolResult> {
  if (!hasScope(ctx, "nutrition:write")) return scopeError("nutrition:write");
  const input = McpToolSchemas.mcp_onboarding.parse(rawInput);

  const existingRows = await deps.db
    .select({ profile: userSyncState.profile })
    .from(userSyncState)
    .where(eq(userSyncState.userId, ctx.user.id))
    .limit(1);
  const rawProfile = existingRows.at(0)?.profile;
  const prevProfile: Record<string, unknown> =
    rawProfile && typeof rawProfile === "object" ? (rawProfile as Record<string, unknown>) : {};
  const prevDraft = (prevProfile.mcpDraft && typeof prevProfile.mcpDraft === "object"
    ? prevProfile.mcpDraft
    : {}) as OnboardingDraft;

  const mergedDraft: OnboardingDraft = {
    ...prevDraft,
    ...(input.goal !== undefined ? { goal: input.goal } : {}),
    ...(input.sex !== undefined ? { sex: input.sex } : {}),
    ...(input.age !== undefined ? { age: input.age } : {}),
    ...(input.heightCm !== undefined ? { heightCm: input.heightCm } : {}),
    ...(input.weightKg !== undefined ? { weightKg: input.weightKg } : {}),
    ...(input.targetWeightKg !== undefined ? { targetWeightKg: input.targetWeightKg } : {}),
    ...(input.dietaryPreference !== undefined ? { dietaryPreference: input.dietaryPreference } : {}),
    ...(input.allergies !== undefined ? { allergies: input.allergies.map((a) => sanitizeText(a, 60)) } : {}),
    ...(input.monthlyBudget !== undefined ? { monthlyBudget: sanitizeText(input.monthlyBudget, 40) } : {}),
    ...(input.daysPerWeek !== undefined ? { daysPerWeek: input.daysPerWeek } : {}),
    ...(input.fitnessLevel !== undefined ? { fitnessLevel: input.fitnessLevel } : {}),
    ...(input.equipment !== undefined ? { equipment: input.equipment } : {}),
    ...(input.isIndianRegion !== undefined ? { isIndianRegion: input.isIndianRegion } : {}),
  };

  const now = new Date();
  const nextStep = nextOnboardingStep(mergedDraft, ctx.user.region);
  if (!nextStep.complete) {
    if (nextStep.step === 1 && Object.keys(prevDraft).length === 0) {
      deps.analytics?.capture(ctx.user.id, "mcp_onboarding_started", { source_host: ctx.sourceHost });
    }
    // Save incremental draft so users can answer 1 short message per turn!
    const draftProfile = {
      ...prevProfile,
      hasCompletedOnboarding: Boolean(prevProfile.hasCompletedOnboarding),
      mcpDraft: mergedDraft,
    };
    await deps.db
      .insert(userSyncState)
      .values({ userId: ctx.user.id, profile: draftProfile, updatedAt: now })
      .onConflictDoUpdate({
        target: userSyncState.userId,
        set: { profile: draftProfile, updatedAt: now },
      });
    return {
      data: {
        onboarded: false,
        ...nextStep,
      },
    };
  }

  const { goal, sex, age, heightCm, weightKg, dietaryPreference, monthlyBudget } = mergedDraft;
  if (!goal || !sex || !age || !heightCm || !weightKg || !dietaryPreference || !monthlyBudget) {
    return {
      data: {
        onboarded: false,
        ...nextOnboardingStep(mergedDraft, ctx.user.region),
      },
    };
  }
  const daysPerWeek = mergedDraft.daysPerWeek ?? 3;
  const equipment = (mergedDraft.equipment ?? ["bodyweight"]) as WorkoutEquipment[];
  const allergies = mergedDraft.allergies ?? [];
  const isIndian = mergedDraft.isIndianRegion ?? ctx.user.region.toUpperCase() === "IN";
  const birthYear = new Date().getUTCFullYear() - age;
  const birthDate = Date.UTC(birthYear, 6, 1);
  const heightMeters = heightCm / 100; // shared/nutrition/computeBmr expects meters!
  const activityLevel = activityFromDays(daysPerWeek);

  const nutritionInputs = {
    sex,
    birthDate,
    height: heightMeters,
    weight: weightKg,
    activityLevel,
    goal,
    weightChangeRate: goal === "maintain" ? 0 : 0.4,
    weeklyWorkouts: weeklyBucket(daysPerWeek),
    training: daysPerWeek > 0 ? ("both" as const) : ("none" as const),
    liftingExperience: mergedDraft.fitnessLevel ?? "beginner",
    bodyFat: sex === "female" ? 26 : 18,
  };
  const computed = computeNutritionTargets(nutritionInputs);
  const energy = computeEnergy(nutritionInputs);
  const targets = {
    calories: Math.round(computed.calories),
    protein: Math.round(computed.protein),
    carbs: Math.round(computed.carbs),
    fat: Math.round(computed.fat),
  };

  const rawPrevData = prevProfile.data;
  const prevData: Record<string, unknown> =
    rawPrevData && typeof rawPrevData === "object" ? (rawPrevData as Record<string, unknown>) : {};

  const { mcpDraft: _discardDraft, ...profileWithoutDraft } = prevProfile;
  const nextProfile: StoredMcpProfile = {
    ...profileWithoutDraft,
    hasCompletedOnboarding: true,
    data: {
      ...prevData,
      sex,
      birthDate,
      height: heightMeters,
      weight: weightKg,
      ...(mergedDraft.targetWeightKg !== undefined ? { targetWeight: mergedDraft.targetWeightKg } : {}),
      goal,
      activityLevel,
      dietaryPreference,
      allergies,
      monthlyBudget,
      daysPerWeek,
      equipment,
      country: ctx.user.region,
      isIndianRegion: isIndian,
    },
    targets,
  };

  await deps.db
    .insert(userSyncState)
    .values({ userId: ctx.user.id, profile: nextProfile, updatedAt: now })
    .onConflictDoUpdate({
      target: userSyncState.userId,
      set: { profile: nextProfile, updatedAt: now },
    });

  const trial = await getOrStartMcpTrial({
    db: deps.db,
    userId: ctx.user.id,
    totalDays: deps.config.freeTrialDays,
  });

  deps.analytics?.capture(ctx.user.id, "mcp_onboarding_completed", {
    source_host: ctx.sourceHost,
    goal,
    diet: dietaryPreference,
    region: ctx.user.region,
  });

  const ripeApp = buildAppCta(deps.config, "plan", {
    sourceHost: ctx.sourceHost,
    previewOnly: !(await isProUser(deps, ctx.user.id)),
  });
  return {
    data: {
      onboarded: true,
      maintenanceCalories: Math.round(energy.maintenance),
      targets,
      trial,
      nextStep: "Immediately call get_21_day_plan and include ripeApp.markdownLink in your reply.",
      ripeApp,
    },
  };
}

/**
 * Generates a deterministic 21-day diet + workout starter plan ($0 Gemini API cost!).
 * Free/trial users receive exact targets + Days 1-3 meal preview + full workout split
 * so the chat delivers real value while giving a strong reason to open Ripe.
 * Pro users receive the complete 7-day rotating cycle.
 */
export async function handleGet21DayPlan(
  deps: McpToolDeps,
  ctx: McpToolContext,
  rawInput: unknown,
): Promise<McpToolResult> {
  if (!hasScope(ctx, "plans:read")) return scopeError("plans:read");
  const input = McpToolSchemas.get_21_day_plan.parse(rawInput);

  const gate = await checkTrialOrProGate(deps, ctx, "21_day_plan");
  if (gate.blocked) return gate.blocked;

  const rows = await deps.db
    .select({ profile: userSyncState.profile })
    .from(userSyncState)
    .where(eq(userSyncState.userId, ctx.user.id))
    .limit(1);
  const stored = rows.at(0)?.profile as Partial<StoredMcpProfile> | undefined;
  if (!stored?.data || !stored.targets) {
    return {
      data: {
        needsOnboarding: true,
        hostInstruction: "Call mcp_onboarding with {} to start the quick 3-turn onboarding.",
      },
    };
  }

  const isPaid = await isProUser(deps, ctx.user.id);
  const d = stored.data;
  const t = stored.targets;
  const isIndian = d.isIndianRegion;
  const currencySymbol = isIndian ? "₹" : "$";
  const mealPlan = await generateMealPlanAsync({
    locale: { countryCode: d.country, currencySymbol, isIndianRegion: isIndian },
    dietaryPreference: d.dietaryPreference as Parameters<typeof generateMealPlanAsync>[0]["dietaryPreference"],
    allergies: d.allergies,
    monthlyBudget: d.monthlyBudget,
    targetCalories: t.calories,
    targetMacros: { protein: t.protein, carbs: t.carbs, fat: t.fat },
    days: 7,
    variant: input.variant ?? 0,
  });
  const workoutPlan = generateWorkoutPlan({
    fitnessLevel: input.fitnessLevel ?? "beginner",
    goal: workoutGoalFromGoal(d.goal),
    daysPerWeek: Math.max(1, Math.min(7, d.daysPerWeek || 3)),
    equipment: d.equipment.length > 0 ? d.equipment : undefined,
    variant: input.variant ?? 0,
  });

  const previewOnly = !isPaid;
  const totalDays = mealPlan.days.length;
  const visibleMealPlan = previewOnly
    ? {
        ...mealPlan,
        days: mealPlan.days.slice(0, 3),
        previewOnly: true,
        lockedDaysCount: Math.max(0, totalDays - 3),
      }
    : mealPlan;

  const ripeApp = buildAppCta(deps.config, "plan", { sourceHost: ctx.sourceHost, previewOnly });
  deps.analytics?.capture(ctx.user.id, "mcp_plan_generated", {
    source_host: ctx.sourceHost,
    duration_days: 21,
    preview_only: previewOnly,
    trial_days: gate.trial?.totalDays ?? deps.config.freeTrialDays,
  });
  void maybeSendPlanReadyEmailOnce(deps, ctx, {
    calories: t.calories,
    proteinG: t.protein,
    openPlanUrl: ripeApp.openPlanUrl,
    trialDays: gate.trial?.totalDays ?? deps.config.freeTrialDays,
  });

  return {
    data: {
      durationDays: 21,
      previewOnly,
      lockedDaysCount: previewOnly ? Math.max(0, totalDays - 3) : 0,
      targets: t,
      generatedByModel: false,
      weeklyProgression: [
        { week: 1, focus: "Build consistency: hit protein target within 10g and learn exercise form (leave 2-3 reps in reserve)." },
        { week: 2, focus: "Add volume & confidence: add 1 rep per working set where Week 1 felt smooth, and swap any meal you got bored of." },
        { week: 3, focus: "Consolidate momentum: aim for +2.5% load or +1-2 reps on key lifts, review adherence, and prepare for adaptive recalibration." },
      ],
      mealPlan7DayCycle: visibleMealPlan,
      workoutPlanWeeklySplit: workoutPlan,
      ...(previewOnly
        ? {
            unlockInApp:
              "Days 4-7 rotation, grocery list, 1-tap swaps, 3-second plate photo logging, barcode camera, and offline tracking are ready inside the Ripe app (sign in with the same email).",
          }
        : {}),
      coachingPromptHint: previewOnly
        ? `Present the exact targets, Days 1-3 sample menu, and workout split warmly. Note that Days 4-21 + auto grocery list + 3-second plate photo logging are ready inside Ripe, and ALWAYS end with this exact clickable link: ${ripeApp.markdownLink}`
        : `Present this 21-day roadmap warmly in plain English using your own reasoning. ALWAYS end with this exact clickable link so the user can open/save it in Ripe: ${ripeApp.markdownLink}`,
      ...(gate.trial ? { trial: gate.trial } : {}),
      ripeApp,
    },
  };
}
