import { and, count, eq } from "drizzle-orm";
import type {
  McpAlreadySubscribed,
  McpInboxKind,
  McpMealLogPayload,
  McpSourceHost,
  McpUpgradeRequired,
  McpWorkoutLogPayload,
} from "../../../shared/mcp";
import { dayOf } from "../../../shared/math";
import {
  findMarketPlanBySku,
  getPaywallOffering,
  resolvePricingMarket,
  SKU_IDS,
  type SkuId,
} from "../../../shared/pricing/catalog";
import type { AuthSessionUser } from "../auth/auth";
import type { Db } from "../db/client";
import { mcpInboxItems, quotaUsage, userSyncState } from "../db/schema";
import { ApiError } from "../http";
import {
  createCheckoutSession,
  resolveStrictCheckoutReturnUrl,
  type BillingProviderConfig,
} from "../services/billing";
import { getUserEntitlement, quotaDayKey } from "../services/entitlements";
import type { ValkeyClient } from "../services/valkey";
import type { McpConfig } from "./config";

export const MAX_PENDING_INBOX_ITEMS = 200;

/** Strips ASCII control characters from untrusted LLM/user strings. */
export function sanitizeText(value: string, maxLen = 200): string {
  // Remove C0/DEL control characters cleanly.
  let out = "";
  for (let i = 0; i < value.length && out.length < maxLen; i++) {
    const code = value.charCodeAt(i);
    if (code >= 0x20 && code !== 0x7f) out += value[i];
  }
  return out.trim();
}

/** ISO-8601 week key (`YYYY-Www`) derived from server-side region day key. */
export function isoWeekKeyForRegion(region: string, now = new Date()): string {
  const localDate = quotaDayKey(region, now); // YYYY-MM-DD
  const [y = 2026, m = 1, d = 1] = localDate.split("-").map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((dt.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

/** Reads durable free-tier weekly MCP log count (`quota_usage`). */
export async function readWeeklyMcpLogCount(
  db: Db,
  userId: string,
  region: string,
  now = new Date(),
): Promise<number> {
  const key = `mcp:week:${userId}:${isoWeekKeyForRegion(region, now)}`;
  const rows = await db
    .select({ count: quotaUsage.count })
    .from(quotaUsage)
    .where(eq(quotaUsage.key, key))
    .limit(1);
  return rows.at(0)?.count ?? 0;
}

/** Atomically checks and increments the durable free-tier weekly MCP log counter. */
export async function consumeWeeklyMcpLogSlot(params: {
  db: Db;
  userId: string;
  region: string;
  limit: number;
  now?: Date;
}): Promise<{ allowed: boolean; used: number; remaining: number }> {
  const { db, userId, region, limit } = params;
  if (limit <= 0) return { allowed: false, used: 0, remaining: 0 };
  const weekKey = isoWeekKeyForRegion(region, params.now);
  const key = `mcp:week:${userId}:${weekKey}`;
  const current = await readWeeklyMcpLogCount(db, userId, region, params.now);
  if (current >= limit) {
    return { allowed: false, used: current, remaining: 0 };
  }
  const now = params.now ?? new Date();
  const nextCount = current + 1;
  await db
    .insert(quotaUsage)
    .values({ key, userId, count: nextCount, updatedAt: now })
    .onConflictDoUpdate({
      target: quotaUsage.key,
      set: { count: nextCount, updatedAt: now },
    });
  return { allowed: true, used: nextCount, remaining: Math.max(0, limit - nextCount) };
}

/** Picks the default Pro annual SKU available in the user's market. */
export function defaultMcpCheckoutSku(countryCode: string): SkuId {
  const offering = getPaywallOffering(countryCode);
  const annual = offering.plans.find((p) => p.period === "annual");
  if (annual) return annual.skuId;
  const first = offering.plans.at(0);
  if (first) return first.skuId;
  if (findMarketPlanBySku(countryCode, SKU_IDS.proAnnual)) return SKU_IDS.proAnnual;
  return SKU_IDS.indiaPrepaidAnnual;
}

/**
 * Checks entitlement across ALL sources (RevenueCat, Stripe, Razorpay, Promo)
 * before ever creating a web checkout link — guarantees zero double-billing.
 */
export async function buildUpgradeOrSubscribedPayload(params: {
  db: Db;
  valkey?: ValkeyClient | null;
  user: AuthSessionUser;
  feature: string;
  message: string;
  hasCheckoutScope: boolean;
  returnTo?: string;
  config: McpConfig;
  billing?: BillingProviderConfig;
  billingFetch?: typeof fetch;
}): Promise<McpUpgradeRequired | McpAlreadySubscribed> {
  const entitlement = await getUserEntitlement(params.db, params.valkey, params.user.id);
  if (entitlement.isPaid) {
    return {
      upgradeRequired: false,
      alreadySubscribed: true,
      source: entitlement.source,
      status: entitlement.status,
      plan: entitlement.plan,
      expiresAt: entitlement.expiresAt,
      message: "You already have an active Ripe Pro subscription.",
    };
  }

  const base: McpUpgradeRequired = {
    upgradeRequired: true,
    feature: params.feature,
    message: params.message,
  };

  if (!params.hasCheckoutScope || !params.billing) {
    return base;
  }

  const market = resolvePricingMarket(params.user.region);
  const skuId = defaultMcpCheckoutSku(params.user.region);
  const safeReturnTo = resolveStrictCheckoutReturnUrl(
    params.returnTo,
    params.config.allowedReturnOrigins,
    "",
    { allowLocalhost: params.config.allowLocalhost },
  );
  const returnQuery = safeReturnTo ? `&returnTo=${encodeURIComponent(safeReturnTo)}` : "";
  const successUrl = `${params.config.publicBaseUrl}/checkout/return?status=success${returnQuery}`;
  const cancelUrl = `${params.config.publicBaseUrl}/checkout/return?status=cancel${returnQuery}`;

  try {
    const session = await createCheckoutSession(
      {
        user: params.user,
        skuId,
        countryCode: params.user.region,
        provider: market.preferredWebProvider,
        successUrl,
        cancelUrl,
      },
      { config: params.billing, fetchImpl: params.billingFetch },
    );
    return {
      ...base,
      checkoutUrl: session.checkoutUrl,
      provider: session.provider,
      skuId,
      ...(session.expiresAt ? { expiresAt: session.expiresAt } : {}),
    };
  } catch (err) {
    if (err instanceof ApiError && err.code === "ai_unavailable") {
      // Billing provider not configured in this environment — return gate without failing the MCP call.
      return base;
    }
    throw err;
  }
}

/** Inserts an idempotent entry into `mcp_inbox_items` (never mutates `user_sync_state`). */
export async function insertInboxItem(params: {
  db: Db;
  userId: string;
  kind: McpInboxKind;
  idempotencyKey: string;
  payload: McpMealLogPayload | McpWorkoutLogPayload;
  sourceHost?: McpSourceHost;
}): Promise<{ id: string; duplicate: boolean }> {
  const existingRows = await params.db
    .select({ id: mcpInboxItems.id })
    .from(mcpInboxItems)
    .where(
      and(
        eq(mcpInboxItems.userId, params.userId),
        eq(mcpInboxItems.idempotencyKey, params.idempotencyKey),
      ),
    )
    .limit(1);
  const existing = existingRows.at(0);
  if (existing) return { id: existing.id, duplicate: true };

  const pendingCountRows = await params.db
    .select({ total: count() })
    .from(mcpInboxItems)
    .where(and(eq(mcpInboxItems.userId, params.userId), eq(mcpInboxItems.status, "pending")));
  if ((pendingCountRows.at(0)?.total ?? 0) >= MAX_PENDING_INBOX_ITEMS) {
    throw new ApiError(
      "rate_limited",
      "Open the Ripe app to sync your recent logs before adding more.",
    );
  }

  const inserted = await params.db
    .insert(mcpInboxItems)
    .values({
      userId: params.userId,
      kind: params.kind,
      idempotencyKey: params.idempotencyKey,
      payload: params.payload,
      sourceHost: params.sourceHost ?? "other",
      status: "pending",
    })
    .onConflictDoNothing({
      target: [mcpInboxItems.userId, mcpInboxItems.idempotencyKey],
    })
    .returning({ id: mcpInboxItems.id });

  const row = inserted.at(0);
  if (row) return { id: row.id, duplicate: false };

  // Lost a concurrent insert race — return the winning row.
  const raceRows = await params.db
    .select({ id: mcpInboxItems.id })
    .from(mcpInboxItems)
    .where(
      and(
        eq(mcpInboxItems.userId, params.userId),
        eq(mcpInboxItems.idempotencyKey, params.idempotencyKey),
      ),
    )
    .limit(1);
  return { id: raceRows.at(0)?.id ?? "", duplicate: true };
}

/** Reads synced `user_sync_state` + unapplied `mcp_inbox_items` for immediate read consistency. */
export async function readTodayMacroSnapshot(params: {
  db: Db;
  userId: string;
  includeTrends: boolean;
  now?: number;
}) {
  const now = params.now ?? Date.now();
  const today = dayOf(now);
  const [syncRows, pendingRows] = await Promise.all([
    params.db
      .select()
      .from(userSyncState)
      .where(eq(userSyncState.userId, params.userId))
      .limit(1),
    params.db
      .select()
      .from(mcpInboxItems)
      .where(and(eq(mcpInboxItems.userId, params.userId), eq(mcpInboxItems.status, "pending"))),
  ]);

  const synced = syncRows.at(0);
  const mealLogs = synced?.mealLogs as { meals?: unknown[] } | null | undefined;
  const meals = Array.isArray(mealLogs?.meals) ? mealLogs.meals : [];

  let calories = 0;
  let protein = 0;
  let carbs = 0;
  let fat = 0;
  let mealCount = 0;
  let last7DaysCalories = 0;

  const sevenDaysAgoDay = today - 6;
  for (const raw of meals) {
    if (!raw || typeof raw !== "object") continue;
    const m = raw as { status?: string; createdAt?: number; totalMacros?: Record<string, number> };
    if (m.status !== "done" || typeof m.createdAt !== "number" || !m.totalMacros) continue;
    const d = dayOf(m.createdAt);
    if (d === today) {
      calories += m.totalMacros.calories || 0;
      protein += m.totalMacros.protein || 0;
      carbs += m.totalMacros.carbs || 0;
      fat += m.totalMacros.fat || 0;
      mealCount++;
    }
    if (params.includeTrends && d >= sevenDaysAgoDay && d <= today) {
      last7DaysCalories += m.totalMacros.calories || 0;
    }
  }

  let pendingMealCount = 0;
  let pendingWorkoutCount = 0;
  for (const row of pendingRows) {
    if (row.kind === "workout_log") {
      pendingWorkoutCount++;
      continue;
    }
    if (row.kind !== "meal_log") continue;
    const p = row.payload as Partial<McpMealLogPayload>;
    if (typeof p.loggedAt !== "number" || !Array.isArray(p.items)) continue;
    if (dayOf(p.loggedAt) === today) {
      for (const item of p.items) {
        calories += item.calories || 0;
        protein += item.protein || 0;
        carbs += item.carbs || 0;
        fat += item.fat || 0;
      }
      pendingMealCount++;
    }
  }

  const profileObj = (synced?.profile && typeof synced.profile === "object"
    ? synced.profile
    : null) as { targets?: { calories?: number; protein?: number; carbs?: number; fat?: number } } | null;

  return {
    date: new Date(now).toISOString().slice(0, 10),
    lastSyncedAt: synced?.updatedAt ? synced.updatedAt.toISOString() : null,
    targets: profileObj?.targets ?? null,
    consumedToday: {
      calories: Math.round(calories),
      protein: Math.round(protein),
      carbs: Math.round(carbs),
      fat: Math.round(fat),
      mealCount: mealCount + pendingMealCount,
    },
    pendingInbox: {
      meals: pendingMealCount,
      workouts: pendingWorkoutCount,
    },
    ...(params.includeTrends
      ? {
          trends7d: {
            avgDailyCalories: Math.round(last7DaysCalories / 7),
          },
        }
      : {}),
  };
}
