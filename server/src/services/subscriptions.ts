import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { SubscriptionStatus } from "../../../shared/api";
import { first, type Db } from "../db/client";
import { aiUsage, subscriptions, users } from "../db/schema";
import { ApiError } from "../http";

/**
 * Pro subscriptions and the free tier's daily allowance.
 *
 * RevenueCat owns the truth (it talks to Google Play and, later, the App
 * Store). This service mirrors it into `subscriptions` whenever RevenueCat
 * sends a webhook or the app asks for a refresh after a purchase. Either way
 * the status is re-read from RevenueCat's API rather than taken from the
 * request, so neither a forged webhook body nor a modified app can grant Pro.
 *
 * The app logs in to RevenueCat with the Ripe user id, so RevenueCat's
 * `app_user_id` is our `users.id`.
 */

/** What is counted per day. Only photos have a free allowance; plans are counted to show demand. */
export type UsageKind = "photo" | "plan";
/** What a free account gets per UTC day. Plans cost no model call and have none (ADR 0005). */
type AllowanceKind = "photo";

/** The `ai_usage.kind` row counting every model call (the daily cap), apart from the free allowances. */
const MODEL_CALLS = "model";

/** One entitlement as RevenueCat reports it, reduced to what Ripe stores. */
export type Entitlement = {
  expiresAt: Date | null;
  periodType: string | null;
  productId: string | null;
  willRenew: boolean;
};

/**
 * Looks up a RevenueCat customer's entitlement. Null means they don't have it
 * (never had, or RevenueCat dropped it). Injected so tests need no network.
 */
export type FetchEntitlement = (appUserId: string) => Promise<Entitlement | null>;

export function createSubscriptionService(deps: {
  db: Db;
  /** Unset when RevenueCat isn't configured: nobody is Pro, refreshes are no-ops. */
  fetchEntitlement?: FetchEntitlement;
  freeAllowance: Record<AllowanceKind, number>;
  /** Everything free for everyone: no daily allowance, and the app hides the paywall. */
  freeForAll?: boolean;
  /**
   * Model calls one account may make per UTC day, Pro and free-for-all
   * included: a ceiling on what any one user can cost. 0 or unset: no cap.
   */
  dailyModelCap?: number;
  now?: () => Date;
}) {
  const { db, fetchEntitlement, freeAllowance } = deps;
  const freeForAll = deps.freeForAll === true;
  const now = deps.now ?? (() => new Date());

  async function isPro(userId: string): Promise<boolean> {
    const row = first(await db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1));
    return isActive(row, now());
  }

  async function usedToday(userId: string, kind: UsageKind): Promise<number> {
    const row = first(
      await db
        .select({ count: aiUsage.count })
        .from(aiUsage)
        .where(and(eq(aiUsage.userId, userId), eq(aiUsage.day, utcDay(now())), eq(aiUsage.kind, kind)))
        .limit(1)
    );
    return row?.count ?? 0;
  }

  async function status(userId: string): Promise<SubscriptionStatus> {
    const row = first(await db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1));
    const pro = isActive(row, now());
    return {
      isPro: pro,
      expiresAt: pro ? (row?.expiresAt?.getTime() ?? null) : null,
      periodType: pro ? toPeriodType(row?.periodType) : null,
      willRenew: pro && (row?.willRenew ?? false),
      freePhotosLeft: pro || freeForAll ? null : Math.max(0, freeAllowance.photo - (await usedToday(userId, "photo"))),
      ...(freeForAll ? { freeForAll: true } : {}),
    };
  }

  /** Re-reads one user's entitlement from RevenueCat and stores it. */
  async function refresh(userId: string): Promise<void> {
    if (!fetchEntitlement) return;
    const entitlement = await fetchEntitlement(userId);
    const values = {
      active: entitlement !== null,
      expiresAt: entitlement?.expiresAt ?? null,
      periodType: entitlement?.periodType ?? null,
      productId: entitlement?.productId ?? null,
      willRenew: entitlement?.willRenew ?? false,
      updatedAt: now(),
    };
    await db
      .insert(subscriptions)
      .values({ userId, ...values })
      .onConflictDoUpdate({ target: subscriptions.userId, set: values });
  }

  return {
    isPro,
    status,

    /** Called by the app right after a purchase or restore (the webhook can lag). */
    async refreshAndGetStatus(userId: string): Promise<SubscriptionStatus> {
      try {
        await refresh(userId);
      } catch (error) {
        // RevenueCat down: answer from what we have; the webhook catches up.
        console.error("[subscriptions] refresh failed", error);
      }
      return status(userId);
    },

    /**
     * Handles a RevenueCat webhook: refreshes every Ripe account the event
     * names (a transfer names both sides). Ids that aren't Ripe users, like
     * RevenueCat's anonymous ids, are ignored.
     */
    async handleWebhook(body: unknown): Promise<void> {
      const parsed = WebhookSchema.safeParse(body);
      if (!parsed.success) throw new ApiError("bad_request", "Not a RevenueCat event");
      const { event } = parsed.data;
      const candidates = new Set(
        [
          event.app_user_id,
          event.original_app_user_id,
          ...(event.aliases ?? []),
          ...(event.transferred_from ?? []),
          ...(event.transferred_to ?? []),
        ].filter((id): id is string => typeof id === "string" && UUID.test(id))
      );
      if (candidates.size === 0) return;
      const known = await db
        .select({ id: users.id })
        .from(users)
        .where(inArray(users.id, [...candidates]));
      // Throwing makes RevenueCat retry later, which is what we want if its API blipped.
      for (const { id } of known) await refresh(id);
    },

    /**
     * Throws `payment_required` when a free user has used today's allowance.
     * Pro users pass (the hourly rate limit still applies to everyone).
     */
    async assertAllowance(userId: string, kind: AllowanceKind): Promise<void> {
      if (!(await hasAllowance(userId, kind))) {
        throw new ApiError("payment_required", "You've used today's free allowance. Upgrade to Ripe Pro for unlimited use.");
      }
    },

    hasAllowance,

    /**
     * Counts one model call against the account's daily cap, or throws
     * `rate_limited` once the cap is reached. Called before the call (a
     * failed call still costs), for everyone, Pro included.
     */
    async chargeModelCall(userId: string): Promise<void> {
      const cap = deps.dailyModelCap ?? 0;
      if (cap <= 0) return;
      const day = utcDay(now());
      const rows = await db
        .insert(aiUsage)
        .values({ userId, day, kind: MODEL_CALLS, count: 1 })
        .onConflictDoUpdate({
          target: [aiUsage.userId, aiUsage.day, aiUsage.kind],
          set: { count: sql`${aiUsage.count} + 1` },
        })
        .returning({ count: aiUsage.count });
      if ((rows.at(0)?.count ?? 0) > cap) {
        throw new ApiError("rate_limited", "You've reached today's limit for photo and AI features. It resets at midnight UTC.");
      }
    },

    /** Counts one successful free use. Call after the work succeeded, so failures are free. */
    async recordUse(userId: string, kind: UsageKind): Promise<void> {
      if (await isPro(userId)) return;
      await db
        .insert(aiUsage)
        .values({ userId, day: utcDay(now()), kind, count: 1 })
        .onConflictDoUpdate({
          target: [aiUsage.userId, aiUsage.day, aiUsage.kind],
          set: { count: sql`${aiUsage.count} + 1` },
        });
    },
  };

  async function hasAllowance(userId: string, kind: AllowanceKind): Promise<boolean> {
    if (freeForAll || (await isPro(userId))) return true;
    return (await usedToday(userId, kind)) < freeAllowance[kind];
  }
}

export type SubscriptionService = ReturnType<typeof createSubscriptionService>;

// --- RevenueCat REST API -------------------------------------------------------

const RevenueCatSubscriberSchema = z.object({
  subscriber: z.object({
    entitlements: z.record(
      z.string(),
      z.object({
        expires_date: z.string().nullable().optional(),
        grace_period_expires_date: z.string().nullable().optional(),
        product_identifier: z.string().optional(),
      })
    ),
    subscriptions: z
      .record(
        z.string(),
        z.object({
          period_type: z.string().nullable().optional(),
          unsubscribe_detected_at: z.string().nullable().optional(),
        })
      )
      .optional(),
  }),
});

/** Reads a customer from RevenueCat's v1 API with the secret key. */
export function revenueCatFetcher(options: { secretKey: string; entitlementId: string }): FetchEntitlement {
  return async (appUserId) => {
    const response = await fetch(
      `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(appUserId)}`,
      {
        headers: { Authorization: `Bearer ${options.secretKey}`, Accept: "application/json" },
        signal: AbortSignal.timeout(10_000),
      }
    );
    if (!response.ok) throw new Error(`RevenueCat responded ${response.status}`);
    const { subscriber } = RevenueCatSubscriberSchema.parse(await response.json());

    const entitlement = subscriber.entitlements[options.entitlementId] as (typeof subscriber.entitlements)[string] | undefined;
    if (!entitlement) return null;
    // During a billing grace period Pro keeps running past the expiry date.
    const ends = [entitlement.expires_date, entitlement.grace_period_expires_date]
      .filter((value): value is string => typeof value === "string")
      .map((value) => new Date(value));
    const expiresAt =
      entitlement.expires_date === null || ends.length === 0
        ? null
        : new Date(Math.max(...ends.map((date) => date.getTime())));
    const productId = entitlement.product_identifier ?? null;
    const subscription = productId ? subscriber.subscriptions?.[productId] : undefined;
    return {
      expiresAt,
      productId,
      periodType: subscription?.period_type ?? null,
      willRenew: subscription ? !subscription.unsubscribe_detected_at : false,
    };
  };
}

const WebhookSchema = z.object({
  event: z.looseObject({
    type: z.string(),
    app_user_id: z.string().optional(),
    original_app_user_id: z.string().optional(),
    aliases: z.array(z.string()).optional(),
    transferred_from: z.array(z.string()).optional(),
    transferred_to: z.array(z.string()).optional(),
  }),
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isActive(
  row: { active: boolean; expiresAt: Date | null } | undefined,
  at: Date
): boolean {
  if (!row?.active) return false;
  return row.expiresAt === null || row.expiresAt > at;
}

function toPeriodType(value: string | null | undefined): SubscriptionStatus["periodType"] {
  const lower = value?.toLowerCase();
  return lower === "trial" || lower === "intro" || lower === "normal" ? lower : null;
}

function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}
