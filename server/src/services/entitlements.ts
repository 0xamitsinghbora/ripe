import { createHmac } from "node:crypto";
import { and, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { DAY_MS } from "../../../shared/math";
import { TIER3_COUNTRIES, TIER_QUOTAS } from "../../../shared/pricing/catalog";
import type { AuthSessionUser } from "../auth/auth";
import type { Db } from "../db/client";
import { aiUsageLedger, quotaTombstones, quotaUsage, subscriptions, user as userTable } from "../db/schema";
import { ApiError } from "../http";
import type { ValkeyClient } from "./valkey";

export type UserEntitlement = {
  isPaid: boolean;
  plan: string | null;
  source: string | null;
  status: string;
  expiresAt: string | null;
};

export type QuotaSnapshot = {
  tier: "paid" | "tier3_free" | "tier1_free";
  used: number;
  limit: number;
  remaining: number;
  window: "daily" | "lifetime";
};

const ENTITLEMENT_TTL_SEC = 300;
const PAID_DAILY_AI_LIMIT = TIER_QUOTAS.paidDailyAiLimit;
const TIER1_LIFETIME_FREE_LIMIT = TIER_QUOTAS.tier1LifetimeFreeLimit;
const TIER3_DAILY_FREE_LIMIT = TIER_QUOTAS.tier3DailyFreeLimit;
const TIER3_HABIT_WINDOW_DAYS = TIER_QUOTAS.tier3HabitWindowDays;
const TIER3_REGIONS = new Set(TIER3_COUNTRIES);
const ACTIVE_SUB_STATUSES = ["active", "trialing", "grace"];

const REGION_UTC_OFFSET_MINUTES: Readonly<Record<string, number>> = {
  IN: 330,
  LK: 330,
  PK: 300,
  BD: 360,
  NP: 345,
};

function utcDayKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Local calendar day key for per-user daily quotas (derived from server-side region to prevent client spoof resets). */
export function quotaDayKey(region: string, now = new Date()): string {
  const offsetMin = REGION_UTC_OFFSET_MINUTES[region.trim().toUpperCase()] ?? 0;
  return new Date(now.getTime() + offsetMin * 60_000).toISOString().slice(0, 10);
}

export function isTier3Region(region: string): boolean {
  return TIER3_REGIONS.has(region.trim().toUpperCase());
}

export function hashEmailForTombstone(secret: string, email: string): string {
  return createHmac("sha256", secret)
    .update(`quota_tombstone:${email.trim().toLowerCase()}`)
    .digest("hex");
}

/**
 * Persists a deleted account's free-tier usage counts under an HMAC-SHA256 email
 * digest so deleting and re-registering cannot reset free AI scan limits.
 */
export async function recordQuotaTombstone(params: {
  db: Db;
  valkey?: ValkeyClient | null;
  secret: string;
  user: AuthSessionUser;
  now?: Date;
}): Promise<void> {
  const { db, valkey, secret, user } = params;
  const now = params.now ?? new Date();
  const today = quotaDayKey(user.region, now);
  const emailHash = hashEmailForTombstone(secret, user.email);

  const lifetimeUsed = await readDurableQuota(db, `quota:lifetime:${user.id}`);
  const tier3DayUsed = await readDailyCounter(db, valkey, `quota:tier3:${user.id}:${today}`);

  await db
    .insert(quotaTombstones)
    .values({
      emailHash,
      lifetimeUsed,
      tier3DayKey: tier3DayUsed > 0 ? today : null,
      tier3DayUsed,
      firstSeenAt: user.createdAt,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: quotaTombstones.emailHash,
      set: {
        lifetimeUsed: sql`GREATEST(${quotaTombstones.lifetimeUsed}, ${lifetimeUsed})`,
        tier3DayKey: today,
        tier3DayUsed: sql`CASE WHEN ${quotaTombstones.tier3DayKey} = ${today} THEN GREATEST(${quotaTombstones.tier3DayUsed}, ${tier3DayUsed}) ELSE ${tier3DayUsed} END`,
        firstSeenAt: sql`LEAST(${quotaTombstones.firstSeenAt}, ${user.createdAt.toISOString()}::timestamptz)`,
        updatedAt: now,
      },
    });
}

/**
 * Restores preserved free-tier usage counts onto a newly created account when a
 * matching email tombstone exists.
 */
export async function restoreQuotaFromTombstone(params: {
  db: Db;
  valkey?: ValkeyClient | null;
  secret: string;
  userId: string;
  email: string;
  region?: string;
  now?: Date;
}): Promise<void> {
  const { db, valkey, secret, userId, email, region } = params;
  const now = params.now ?? new Date();
  const emailHash = hashEmailForTombstone(secret, email);

  const rows = await db
    .select()
    .from(quotaTombstones)
    .where(eq(quotaTombstones.emailHash, emailHash))
    .limit(1);
  const tombstone = rows.at(0);
  if (!tombstone) return;
  const today = quotaDayKey(region ?? "", now);

  if (tombstone.lifetimeUsed > 0) {
    const key = `quota:lifetime:${userId}`;
    await db
      .insert(quotaUsage)
      .values({ key, userId, count: tombstone.lifetimeUsed, updatedAt: now })
      .onConflictDoUpdate({
        target: quotaUsage.key,
        set: {
          count: sql`GREATEST(${quotaUsage.count}, ${tombstone.lifetimeUsed})`,
          updatedAt: now,
        },
      });
  }

  if (tombstone.tier3DayKey === today && tombstone.tier3DayUsed > 0) {
    const key = `quota:tier3:${userId}:${today}`;
    await db
      .insert(quotaUsage)
      .values({ key, userId, count: tombstone.tier3DayUsed, updatedAt: now })
      .onConflictDoUpdate({
        target: quotaUsage.key,
        set: {
          count: sql`GREATEST(${quotaUsage.count}, ${tombstone.tier3DayUsed})`,
          updatedAt: now,
        },
      });
    if (valkey) {
      await valkey.set(key, String(tombstone.tier3DayUsed), "EX", 86_400).catch(() => undefined);
    }
  }

  if (tombstone.firstSeenAt.getTime() < now.getTime()) {
    await db
      .update(userTable)
      .set({ createdAt: tombstone.firstSeenAt, updatedAt: now })
      .where(eq(userTable.id, userId));
  }
}

/** Everyone has Pro while there is no way to pay. `promo`: nothing to cancel or renew. */
const EVERYONE_PRO_ENTITLEMENT: UserEntitlement = {
  isPaid: true,
  plan: null,
  source: "promo",
  status: "active",
  expiresAt: null,
};
let isEveryonePro = false;

/** Set once at startup from `EVERYONE_PRO`. Nothing is written to accounts, so turning it off restores real plans. */
export function setEveryonePro(on: boolean): void {
  isEveryonePro = on;
}

export function getEveryonePro(): boolean {
  return isEveryonePro;
}

export async function getUserEntitlement(
  db: Db,
  valkey: ValkeyClient | null | undefined,
  userId: string,
): Promise<UserEntitlement> {
  if (isEveryonePro) return EVERYONE_PRO_ENTITLEMENT;
  const cacheKey = `entitlement:${userId}`;
  if (valkey) {
    try {
      const cached = await valkey.get(cacheKey);
      if (cached) return JSON.parse(cached) as UserEntitlement;
    } catch {
      // Cache read failure falls through to Postgres.
    }
  }

  const now = new Date();
  const rows = await db
    .select()
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.userId, userId),
        inArray(subscriptions.status, ACTIVE_SUB_STATUSES),
        or(isNull(subscriptions.expiresAt), gt(subscriptions.expiresAt, now)),
      ),
    )
    .orderBy(desc(subscriptions.updatedAt))
    .limit(1);

  const sub = rows.at(0);
  const entitlement: UserEntitlement = sub
    ? {
        isPaid: true,
        plan: sub.productId,
        source: sub.source,
        status: sub.status,
        expiresAt: sub.expiresAt ? sub.expiresAt.toISOString() : null,
      }
    : {
        isPaid: false,
        plan: null,
        source: null,
        status: "free",
        expiresAt: null,
      };

  if (valkey) {
    await valkey.set(cacheKey, JSON.stringify(entitlement), "EX", ENTITLEMENT_TTL_SEC).catch(() => undefined);
  }
  return entitlement;
}

export async function invalidateEntitlement(
  valkey: ValkeyClient | null | undefined,
  userId: string,
): Promise<void> {
  if (!valkey) return;
  await valkey.del(`entitlement:${userId}`).catch(() => undefined);
}

export async function upsertSubscription(
  db: Db,
  valkey: ValkeyClient | null | undefined,
  params: {
    userId: string;
    source: "revenuecat" | "stripe" | "razorpay" | "promo";
    externalId?: string | null;
    productId: string;
    status: "trialing" | "active" | "grace" | "expired" | "canceled";
    expiresAt?: Date | null;
    rawPayload: unknown;
  },
): Promise<void> {
  await db
    .insert(subscriptions)
    .values({
      userId: params.userId,
      source: params.source,
      externalId: params.externalId ?? null,
      productId: params.productId,
      status: params.status,
      expiresAt: params.expiresAt ?? null,
      rawPayload: params.rawPayload,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [subscriptions.userId, subscriptions.source],
      set: {
        externalId: params.externalId ?? null,
        productId: params.productId,
        status: params.status,
        expiresAt: params.expiresAt ?? null,
        rawPayload: params.rawPayload,
        updatedAt: new Date(),
      },
    });
  await invalidateEntitlement(valkey, params.userId);
}

async function incrementDurableQuota(db: Db, key: string, userId: string): Promise<number> {
  const rows = await db
    .insert(quotaUsage)
    .values({ key, userId, count: 1 })
    .onConflictDoUpdate({
      target: quotaUsage.key,
      set: {
        count: sql`${quotaUsage.count} + 1`,
        updatedAt: new Date(),
      },
    })
    .returning({ count: quotaUsage.count });
  const row = rows.at(0);
  return row ? row.count : 1;
}

async function readDurableQuota(db: Db, key: string): Promise<number> {
  const rows = await db
    .select({ count: quotaUsage.count })
    .from(quotaUsage)
    .where(eq(quotaUsage.key, key))
    .limit(1);
  const row = rows.at(0);
  return row ? row.count : 0;
}

async function incrementDailyCounter(
  db: Db,
  valkey: ValkeyClient | null | undefined,
  key: string,
  userId: string,
): Promise<number> {
  if (valkey) {
    try {
      const next = await valkey.incr(key);
      if (next === 1) await valkey.expire(key, 86_400);
      return next;
    } catch {
      // Fall back to Postgres if Valkey is unreachable.
    }
  }
  return incrementDurableQuota(db, key, userId);
}

async function readDailyCounter(
  db: Db,
  valkey: ValkeyClient | null | undefined,
  key: string,
): Promise<number> {
  if (valkey) {
    try {
      const raw = await valkey.get(key);
      if (raw !== null) return Number.parseInt(raw, 10) || 0;
    } catch {
      // Fall through.
    }
  }
  return readDurableQuota(db, key);
}

function accountAgeDays(createdAt: Date, now: Date): number {
  return Math.floor((now.getTime() - createdAt.getTime()) / DAY_MS);
}

export async function getQuotaSnapshot(params: {
  db: Db;
  valkey?: ValkeyClient | null;
  user: AuthSessionUser;
  entitlement?: UserEntitlement;
  now?: Date;
}): Promise<QuotaSnapshot> {
  const { db, valkey, user } = params;
  const now = params.now ?? new Date();
  const entitlement = params.entitlement ?? (await getUserEntitlement(db, valkey, user.id));

  if (entitlement.isPaid) {
    const key = `quota:paid:${user.id}:${quotaDayKey(user.region, now)}`;
    const used = await readDailyCounter(db, valkey, key);
    return {
      tier: "paid",
      used,
      limit: PAID_DAILY_AI_LIMIT,
      remaining: Math.max(0, PAID_DAILY_AI_LIMIT - used),
      window: "daily",
    };
  }

  if (isTier3Region(user.region)) {
    const ageDays = accountAgeDays(user.createdAt, now);
    const limit = ageDays < TIER3_HABIT_WINDOW_DAYS ? TIER3_DAILY_FREE_LIMIT : 0;
    const key = `quota:tier3:${user.id}:${quotaDayKey(user.region, now)}`;
    const used = limit > 0 ? await readDailyCounter(db, valkey, key) : 0;
    return {
      tier: "tier3_free",
      used,
      limit,
      remaining: Math.max(0, limit - used),
      window: "daily",
    };
  }

  const key = `quota:lifetime:${user.id}`;
  const used = await readDurableQuota(db, key);
  return {
    tier: "tier1_free",
    used,
    limit: TIER1_LIFETIME_FREE_LIMIT,
    remaining: Math.max(0, TIER1_LIFETIME_FREE_LIMIT - used),
    window: "lifetime",
  };
}

/**
 * Enforces Stage 1 per-user tier quotas (01_production_architecture_and_scaling.md §2.C.6):
 * - Paid subscriber: 10 AI calls/day
 * - Tier-3 / India free: 1 AI call/day for Days 1–14, then 0
 * - Tier-1 free: 3 lifetime AI scans
 */
export async function checkAndConsumeAiQuota(params: {
  db: Db;
  valkey?: ValkeyClient | null;
  user: AuthSessionUser;
  now?: Date;
}): Promise<{ entitlement: UserEntitlement; quota: QuotaSnapshot }> {
  const { db, valkey, user } = params;
  const now = params.now ?? new Date();
  const entitlement = await getUserEntitlement(db, valkey, user.id);

  if (entitlement.isPaid) {
    const key = `quota:paid:${user.id}:${quotaDayKey(user.region, now)}`;
    const used = await incrementDailyCounter(db, valkey, key, user.id);
    if (used > PAID_DAILY_AI_LIMIT) {
      throw new ApiError("rate_limited", `Daily AI limit reached (${PAID_DAILY_AI_LIMIT}/day). Resets tomorrow.`);
    }
    return {
      entitlement,
      quota: {
        tier: "paid",
        used,
        limit: PAID_DAILY_AI_LIMIT,
        remaining: Math.max(0, PAID_DAILY_AI_LIMIT - used),
        window: "daily",
      },
    };
  }

  if (isTier3Region(user.region)) {
    const ageDays = accountAgeDays(user.createdAt, now);
    if (ageDays >= TIER3_HABIT_WINDOW_DAYS) {
      throw new ApiError(
        "forbidden",
        `Your ${TIER3_HABIT_WINDOW_DAYS}-day free AI trial has ended. Upgrade to continue using AI logging.`,
      );
    }
    const key = `quota:tier3:${user.id}:${quotaDayKey(user.region, now)}`;
    const used = await incrementDailyCounter(db, valkey, key, user.id);
    if (used > TIER3_DAILY_FREE_LIMIT) {
      throw new ApiError(
        "rate_limited",
        `You used today's free AI scan. Upgrade for up to ${PAID_DAILY_AI_LIMIT} AI logs/day.`,
      );
    }
    return {
      entitlement,
      quota: {
        tier: "tier3_free",
        used,
        limit: TIER3_DAILY_FREE_LIMIT,
        remaining: Math.max(0, TIER3_DAILY_FREE_LIMIT - used),
        window: "daily",
      },
    };
  }

  const key = `quota:lifetime:${user.id}`;
  const used = await incrementDurableQuota(db, key, user.id);
  if (used > TIER1_LIFETIME_FREE_LIMIT) {
    throw new ApiError(
      "forbidden",
      `You've used all ${TIER1_LIFETIME_FREE_LIMIT} lifetime free AI scans. Start your free trial to unlock more.`,
    );
  }
  return {
    entitlement,
    quota: {
      tier: "tier1_free",
      used,
      limit: TIER1_LIFETIME_FREE_LIMIT,
      remaining: Math.max(0, TIER1_LIFETIME_FREE_LIMIT - used),
      window: "lifetime",
    },
  };
}

async function decrementDurableQuota(db: Db, key: string): Promise<void> {
  await db
    .update(quotaUsage)
    .set({
      count: sql`GREATEST(${quotaUsage.count} - 1, 0)`,
      updatedAt: new Date(),
    })
    .where(eq(quotaUsage.key, key));
}

async function decrementDailyCounter(
  db: Db,
  valkey: ValkeyClient | null | undefined,
  key: string,
): Promise<void> {
  if (valkey) {
    try {
      const next = await valkey.decr(key);
      if (next < 0) await valkey.set(key, "0", "EX", 86_400);
      return;
    } catch {
      // Fall back to Postgres if Valkey is unreachable.
    }
  }
  await decrementDurableQuota(db, key);
}

/**
 * Releases one consumed AI quota unit (floored at 0) when a vision call rejects
 * a capture as unusable (e.g. dark/blurry/no-face skin photo) so bad captures
 * don't waste the user's allowance. IP rate limits and global daily budget still apply.
 */
export async function refundAiQuota(params: {
  db: Db;
  valkey?: ValkeyClient | null;
  user: AuthSessionUser;
  now?: Date;
}): Promise<void> {
  const { db, valkey, user } = params;
  const now = params.now ?? new Date();
  const entitlement = await getUserEntitlement(db, valkey, user.id);

  if (entitlement.isPaid) {
    await decrementDailyCounter(db, valkey, `quota:paid:${user.id}:${quotaDayKey(user.region, now)}`);
    return;
  }
  if (isTier3Region(user.region)) {
    await decrementDailyCounter(db, valkey, `quota:tier3:${user.id}:${quotaDayKey(user.region, now)}`);
    return;
  }
  await decrementDurableQuota(db, `quota:lifetime:${user.id}`);
}

const AI_USAGE_BUFFER_KEY = "ai_usage:buffer";
const AI_USAGE_FLUSH_THRESHOLD = 25;

type BufferedAiUsageRow = {
  userId: string | null;
  endpoint: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
};

/** Flushes buffered AI usage events from Valkey into Postgres in a single bulk insert. */
export async function flushAiUsageBuffer(db: Db, valkey: ValkeyClient | null | undefined): Promise<number> {
  if (!valkey) return 0;
  try {
    const rawItems = await valkey.lrange(AI_USAGE_BUFFER_KEY, 0, 199);
    if (rawItems.length === 0) return 0;
    const rows: BufferedAiUsageRow[] = [];
    for (const raw of rawItems) {
      try {
        rows.push(JSON.parse(raw) as BufferedAiUsageRow);
      } catch {
        // Ignore malformed buffered entry.
      }
    }
    if (rows.length > 0) {
      await db.insert(aiUsageLedger).values(rows);
    }
    await valkey.ltrim(AI_USAGE_BUFFER_KEY, rawItems.length, -1);
    return rows.length;
  } catch (err) {
    console.error("[ai_usage_ledger] buffered flush failed", err);
    return 0;
  }
}

/** Soft daily circuit breaker across all users to prevent runaway Gemini billing. */
export async function checkGlobalDailyAiBudget(params: {
  valkey: ValkeyClient | null | undefined;
  limit: number | undefined;
  now?: Date;
}): Promise<void> {
  if (!params.valkey || !params.limit || params.limit <= 0) return;
  try {
    const key = `global:ai_calls:${utcDayKey(params.now)}`;
    const used = await params.valkey.incr(key);
    if (used === 1) await params.valkey.expire(key, 86_400);
    if (used > params.limit) {
      throw new ApiError("ai_unavailable", "AI daily budget reached; using deterministic mode.");
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    // Fail open on Valkey network hiccups so real traffic isn't dropped.
  }
}

export async function recordAiUsage(params: {
  db: Db;
  valkey?: ValkeyClient | null;
  userId?: string;
  endpoint: string;
  model: string;
  inputTokens?: number;
  outputTokens?: number;
  thinkingTokens?: number;
}): Promise<void> {
  const row: BufferedAiUsageRow = {
    userId: params.userId ?? null,
    endpoint: params.endpoint,
    model: params.model,
    inputTokens: params.inputTokens ?? 0,
    outputTokens: params.outputTokens ?? 0,
    thinkingTokens: params.thinkingTokens ?? 0,
  };
  if (params.valkey) {
    try {
      const len = await params.valkey.rpush(AI_USAGE_BUFFER_KEY, JSON.stringify(row));
      if (len >= AI_USAGE_FLUSH_THRESHOLD) {
        await flushAiUsageBuffer(params.db, params.valkey);
      }
      return;
    } catch {
      // Fall back to direct Postgres write on Valkey hiccup.
    }
  }
  await params.db
    .insert(aiUsageLedger)
    .values(row)
    .catch((err: unknown) => {
      console.error("[ai_usage_ledger] insert failed", err);
    });
}
