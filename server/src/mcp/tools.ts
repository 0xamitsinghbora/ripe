import { checkMealPlanFeasibilityAsync } from "../plans/planPool";
import {
  handleAskCoach,
  handleMealRecipe,
  handleRecalibration,
  handleSwapMeal,
  handleUpgradeCheckout,
} from "./proTools";
import {
  buildUpgradeOrSubscribedPayload,
  consumeWeeklyMcpLogSlot,
  insertInboxItem,
  readTodayMacroSnapshot,
  readWeeklyMcpLogCount,
  sanitizeText,
} from "./toolHelpers";
import {
  hasScope,
  isProUser,
  loadAuthSessionUser,
  McpToolSchemas,
  requireProOrUpgrade,
  scopeError,
  type McpToolContext,
  type McpToolDeps,
  type McpToolResult,
} from "./toolSchemas";

export {
  loadAuthSessionUser,
  McpToolSchemas,
  type McpToolContext,
  type McpToolDeps,
  type McpToolResult,
};

async function requireFreeLogSlotOrUpgrade(
  deps: McpToolDeps,
  ctx: McpToolContext,
): Promise<McpToolResult | null> {
  if (await isProUser(deps, ctx.user.id)) return null;
  const slot = await consumeWeeklyMcpLogSlot({
    db: deps.db,
    userId: ctx.user.id,
    region: ctx.user.region,
    limit: deps.config.freeWeeklyLogs,
  });
  if (slot.allowed) return null;
  const payload = await buildUpgradeOrSubscribedPayload({
    db: deps.db,
    valkey: deps.valkey,
    user: ctx.user,
    feature: "unlimited_mcp_logging",
    message: `You've used your ${deps.config.freeWeeklyLogs} free weekly logs. Upgrade to Ripe Pro to keep logging and sync to your phone.`,
    hasCheckoutScope: hasScope(ctx, "billing:checkout"),
    config: deps.config,
    billing: deps.billing,
    billingFetch: deps.billingFetch,
  });
  return { data: payload };
}

export async function runMcpTool(
  deps: McpToolDeps,
  ctx: McpToolContext,
  toolName: keyof typeof McpToolSchemas,
  rawInput: unknown,
): Promise<McpToolResult> {
  deps.analytics?.capture(ctx.user.id, "mcp_tool_called", {
    tool: toolName,
    source_host: ctx.sourceHost,
    mode: deps.config.accessMode,
  });

  // Kill-switch check: in `pro_only` mode, only Pro users may call tools other than checkout.
  if (deps.config.accessMode === "pro_only" && toolName !== "get_upgrade_checkout") {
    const blocked = await requireProOrUpgrade(
      deps,
      ctx,
      toolName,
      "Ripe MCP access currently requires an active Ripe Pro subscription.",
    );
    if (blocked) return blocked;
  }

  switch (toolName) {
    case "get_today_summary": {
      if (!hasScope(ctx, "nutrition:read")) return scopeError("nutrition:read");
      const input = McpToolSchemas.get_today_summary.parse(rawInput);
      const isPaid = await isProUser(deps, ctx.user.id);
      const wantsTrends = Boolean(input.includeTrends);
      if (wantsTrends && !isPaid) {
        const snapshot = await readTodayMacroSnapshot({ db: deps.db, userId: ctx.user.id, includeTrends: false });
        const upgrade = await buildUpgradeOrSubscribedPayload({
          db: deps.db,
          valkey: deps.valkey,
          user: ctx.user,
          feature: "history_trends",
          message: "Today's snapshot is free. Upgrade to Ripe Pro for 7-day/30-day trends.",
          hasCheckoutScope: hasScope(ctx, "billing:checkout"),
          config: deps.config,
          billing: deps.billing,
          billingFetch: deps.billingFetch,
        });
        return { data: { ...snapshot, ...upgrade } };
      }
      const snapshot = await readTodayMacroSnapshot({
        db: deps.db,
        userId: ctx.user.id,
        includeTrends: wantsTrends && isPaid,
      });
      const weeklyUsed = isPaid
        ? null
        : await readWeeklyMcpLogCount(deps.db, ctx.user.id, ctx.user.region);
      return {
        data: {
          ...snapshot,
          tier: isPaid ? "pro" : "free",
          ...(weeklyUsed !== null
            ? {
                freeWeeklyLogs: {
                  used: weeklyUsed,
                  limit: deps.config.freeWeeklyLogs,
                  remaining: Math.max(0, deps.config.freeWeeklyLogs - weeklyUsed),
                },
              }
            : {}),
        },
      };
    }

    case "lookup_barcode": {
      if (!hasScope(ctx, "nutrition:read")) return scopeError("nutrition:read");
      const { code } = McpToolSchemas.lookup_barcode.parse(rawInput);
      const product = await deps.foods.barcode(code, ctx.user.region);
      return { data: { found: true, product } };
    }

    case "check_meal_feasibility": {
      if (!hasScope(ctx, "plans:read")) return scopeError("plans:read");
      const input = McpToolSchemas.check_meal_feasibility.parse(rawInput);
      const isIndian = input.isIndianRegion ?? ctx.user.region.toUpperCase() === "IN";
      const result = await checkMealPlanFeasibilityAsync({
        locale: {
          countryCode: input.countryCode ?? ctx.user.region,
          currencySymbol: input.currencySymbol ?? (isIndian ? "₹" : "$"),
          isIndianRegion: isIndian,
        },
        dietaryPreference: input.dietaryPreference,
        allergies: input.allergies ?? [],
        monthlyBudget: sanitizeText(input.monthlyBudget, 40),
        targetCalories: input.targetCalories,
        targetMacros: input.targetProteinG
          ? { protein: input.targetProteinG, carbs: 180, fat: 60 }
          : undefined,
        avoidFoods: input.avoidFoods?.map((f) => sanitizeText(f, 120)),
        days: 1,
      });
      return { data: { ...result } };
    }

    case "log_meal_structured": {
      if (!hasScope(ctx, "nutrition:write")) return scopeError("nutrition:write");
      const input = McpToolSchemas.log_meal_structured.parse(rawInput);
      const blocked = await requireFreeLogSlotOrUpgrade(deps, ctx);
      if (blocked) return blocked;
      const saved = await insertInboxItem({
        db: deps.db,
        userId: ctx.user.id,
        kind: "meal_log",
        idempotencyKey: sanitizeText(input.idempotencyKey, 128),
        sourceHost: ctx.sourceHost,
        payload: {
          name: sanitizeText(input.name, 160),
          mealType: input.mealType,
          loggedAt: input.loggedAt ?? Date.now(),
          ...(input.notes ? { notes: sanitizeText(input.notes, 200) } : {}),
          items: input.items.map((item) => ({ ...item, name: sanitizeText(item.name, 120) })),
        },
      });
      return { data: { queued: true, inboxItemId: saved.id, duplicate: saved.duplicate } };
    }

    case "log_workout_structured": {
      if (!hasScope(ctx, "nutrition:write")) return scopeError("nutrition:write");
      const input = McpToolSchemas.log_workout_structured.parse(rawInput);
      const blocked = await requireFreeLogSlotOrUpgrade(deps, ctx);
      if (blocked) return blocked;
      const saved = await insertInboxItem({
        db: deps.db,
        userId: ctx.user.id,
        kind: "workout_log",
        idempotencyKey: sanitizeText(input.idempotencyKey, 128),
        sourceHost: ctx.sourceHost,
        payload: {
          title: sanitizeText(input.title, 120),
          startedAt: input.startedAt ?? Date.now(),
          durationSeconds: input.durationSeconds ?? 0,
          ...(input.rpe !== undefined ? { rpe: input.rpe } : {}),
          ...(input.notes ? { notes: sanitizeText(input.notes, 200) } : {}),
          exercises: input.exercises.map((ex) => ({
            exerciseName: sanitizeText(ex.exerciseName, 120),
            ...(ex.muscleGroup ? { muscleGroup: sanitizeText(ex.muscleGroup, 60) } : {}),
            ...(ex.equipment ? { equipment: sanitizeText(ex.equipment, 60) } : {}),
            sets: ex.sets,
          })),
        },
      });
      return { data: { queued: true, inboxItemId: saved.id, duplicate: saved.duplicate } };
    }

    case "swap_meal":
      return handleSwapMeal(deps, ctx, rawInput);
    case "get_nutrition_recalibration":
      return handleRecalibration(deps, ctx, rawInput);
    case "ask_ripe_coach":
      return handleAskCoach(deps, ctx, rawInput);
    case "get_meal_recipe":
      return handleMealRecipe(deps, ctx, rawInput);
    case "get_upgrade_checkout":
      return handleUpgradeCheckout(deps, ctx, rawInput);
  }
}
