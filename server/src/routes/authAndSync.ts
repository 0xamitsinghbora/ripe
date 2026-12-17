import { createHmac, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Context, Hono } from "hono";
import { z } from "zod";
import type {
  MeResponse,
  PresignPhotoResponse,
  SyncStateResponse,
} from "../../../shared/api";
import { getSessionUser, type AuthSessionUser, type RipeAuth } from "../auth/auth";
import type { Db } from "../db/client";
import { subscriptions, userSyncState } from "../db/schema";
import { ApiError, readJson } from "../http";
import {
  getQuotaSnapshot,
  getUserEntitlement,
  invalidateEntitlement,
} from "../services/entitlements";
import { MAX_PHOTO_BYTES, type PhotoStore } from "../services/photos";
import type { ValkeyClient } from "../services/valkey";

export type AuthRoutesDeps = {
  auth: RipeAuth;
  db: Db;
  valkey?: ValkeyClient | null;
  photos: PhotoStore;
  authRequired?: boolean;
  webhookSecrets?: {
    revenuecat?: string;
    stripe?: string;
    razorpay?: string;
  };
};

const SyncStateSchema = z.object({
  profile: z.unknown().optional(),
  mealLogs: z.unknown().optional(),
  workoutLogs: z.unknown().optional(),
  bodyweightLogs: z.unknown().optional(),
  mealPlan: z.unknown().optional(),
  workoutPlan: z.unknown().optional(),
  settings: z.unknown().optional(),
  schemaVersion: z.number().int().positive().max(1000).optional(),
});

const PresignSchema = z.object({
  contentType: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]),
  bytes: z.number().int().positive().max(MAX_PHOTO_BYTES),
});

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

function verifyStripeSignature(rawBody: string, header: string | undefined, secret: string): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(
    header.split(",").map((kv) => {
      const idx = kv.indexOf("=");
      return idx > 0 ? [kv.slice(0, idx).trim(), kv.slice(idx + 1).trim()] : ["", ""];
    }),
  );
  if (!parts.t || !parts.v1) return false;
  const expected = createHmac("sha256", secret).update(`${parts.t}.${rawBody}`).digest("hex");
  return safeEqual(expected, parts.v1);
}

function verifyHmacHex(rawBody: string, signature: string | undefined, secret: string): boolean {
  if (!signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqual(expected, signature);
}

async function upsertSubscription(
  db: Db,
  valkey: ValkeyClient | null | undefined,
  params: {
    userId: string;
    source: "revenuecat" | "stripe" | "razorpay";
    externalId?: string | null;
    productId: string;
    status: "trialing" | "active" | "grace" | "expired" | "canceled";
    expiresAt?: Date | null;
    rawPayload: unknown;
  },
) {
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

export async function resolveOptionalUser(
  c: Context,
  auth: RipeAuth,
): Promise<AuthSessionUser | null> {
  return getSessionUser(auth, c.req.raw.headers);
}

export function registerAuthAndSyncRoutes(app: Hono, deps: AuthRoutesDeps) {
  const { auth, db, valkey, photos, webhookSecrets } = deps;

  // Better Auth HTTP endpoints (/api/auth/email-otp/*, /api/auth/get-session, /api/auth/sign-out, etc.)
  app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));

  app.get("/v1/me", async (c) => {
    const user = await resolveOptionalUser(c, auth);
    if (!user) throw new ApiError("unauthorized", "Sign in required");
    const entitlement = await getUserEntitlement(db, valkey, user.id);
    const quota = await getQuotaSnapshot({ db, valkey, user, entitlement });
    return c.json<MeResponse>({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        region: user.region,
        createdAt: user.createdAt.toISOString(),
      },
      entitlement,
      quota,
    });
  });

  app.get("/v1/sync/state", async (c) => {
    const user = await resolveOptionalUser(c, auth);
    if (!user) throw new ApiError("unauthorized", "Sign in required");
    const rows = await db
      .select()
      .from(userSyncState)
      .where(eq(userSyncState.userId, user.id))
      .limit(1);
    const row = rows.at(0);
    if (!row) {
      return c.json<SyncStateResponse>({ schemaVersion: 1, updatedAt: null });
    }
    return c.json<SyncStateResponse>({
      profile: row.profile ?? undefined,
      mealLogs: row.mealLogs ?? undefined,
      workoutLogs: row.workoutLogs ?? undefined,
      bodyweightLogs: row.bodyweightLogs ?? undefined,
      mealPlan: row.mealPlan ?? undefined,
      workoutPlan: row.workoutPlan ?? undefined,
      settings: row.settings ?? undefined,
      schemaVersion: row.schemaVersion,
      updatedAt: row.updatedAt.toISOString(),
    });
  });

  app.put("/v1/sync/state", async (c) => {
    const user = await resolveOptionalUser(c, auth);
    if (!user) throw new ApiError("unauthorized", "Sign in required");
    const body = await readJson(c, SyncStateSchema);
    const now = new Date();
    const savedRows = await db
      .insert(userSyncState)
      .values({
        userId: user.id,
        profile: body.profile ?? null,
        mealLogs: body.mealLogs ?? null,
        workoutLogs: body.workoutLogs ?? null,
        bodyweightLogs: body.bodyweightLogs ?? null,
        mealPlan: body.mealPlan ?? null,
        workoutPlan: body.workoutPlan ?? null,
        settings: body.settings ?? null,
        schemaVersion: body.schemaVersion ?? 1,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: userSyncState.userId,
        set: {
          ...(body.profile !== undefined ? { profile: body.profile } : {}),
          ...(body.mealLogs !== undefined ? { mealLogs: body.mealLogs } : {}),
          ...(body.workoutLogs !== undefined ? { workoutLogs: body.workoutLogs } : {}),
          ...(body.bodyweightLogs !== undefined ? { bodyweightLogs: body.bodyweightLogs } : {}),
          ...(body.mealPlan !== undefined ? { mealPlan: body.mealPlan } : {}),
          ...(body.workoutPlan !== undefined ? { workoutPlan: body.workoutPlan } : {}),
          ...(body.settings !== undefined ? { settings: body.settings } : {}),
          ...(body.schemaVersion !== undefined ? { schemaVersion: body.schemaVersion } : {}),
          updatedAt: now,
        },
      })
      .returning();
    const saved = savedRows.at(0);
    if (!saved) {
      return c.json<SyncStateResponse>({
        schemaVersion: body.schemaVersion ?? 1,
        updatedAt: now.toISOString(),
      });
    }

    return c.json<SyncStateResponse>({
      profile: saved.profile ?? undefined,
      mealLogs: saved.mealLogs ?? undefined,
      workoutLogs: saved.workoutLogs ?? undefined,
      bodyweightLogs: saved.bodyweightLogs ?? undefined,
      mealPlan: saved.mealPlan ?? undefined,
      workoutPlan: saved.workoutPlan ?? undefined,
      settings: saved.settings ?? undefined,
      schemaVersion: saved.schemaVersion,
      updatedAt: saved.updatedAt.toISOString(),
    });
  });

  app.post("/v1/photos/presign", async (c) => {
    const user = await resolveOptionalUser(c, auth);
    if (deps.authRequired && !user) throw new ApiError("unauthorized", "Sign in required");
    const { contentType, bytes } = await readJson(c, PresignSchema);
    const result = await photos.createPresignedUpload(contentType, bytes, user?.id);
    return c.json<PresignPhotoResponse>(result);
  });

  // --- Signed Billing Webhooks ----------------------------------------------

  app.post("/v1/webhooks/revenuecat", async (c) => {
    const secret = webhookSecrets?.revenuecat;
    if (!secret) throw new ApiError("forbidden", "RevenueCat webhook secret not configured");
    const authHeader = c.req.header("authorization") ?? "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : authHeader.trim();
    if (!token || !safeEqual(token, secret)) {
      throw new ApiError("unauthorized", "Invalid RevenueCat webhook authorization");
    }
    const payload = (await c.req.json().catch(() => null)) as {
      event?: {
        id?: string;
        type?: string;
        app_user_id?: string;
        product_id?: string;
        expiration_at_ms?: number | null;
        period_type?: string;
      };
    } | null;
    const ev = payload?.event;
    if (!ev?.app_user_id || !ev.type) {
      throw new ApiError("bad_request", "Malformed RevenueCat webhook event");
    }
    const statusMap: Record<string, "trialing" | "active" | "grace" | "expired" | "canceled"> = {
      INITIAL_PURCHASE: ev.period_type === "TRIAL" ? "trialing" : "active",
      RENEWAL: "active",
      PRODUCT_CHANGE: "active",
      UNCANCELLATION: "active",
      BILLING_ISSUE: "grace",
      CANCELLATION: "canceled",
      EXPIRATION: "expired",
    };
    const status = ev.type in statusMap ? statusMap[ev.type] : undefined;
    if (status) {
      await upsertSubscription(db, valkey, {
        userId: ev.app_user_id,
        source: "revenuecat",
        externalId: ev.id ?? null,
        productId: ev.product_id ?? "ripe_pro",
        status,
        expiresAt: ev.expiration_at_ms ? new Date(ev.expiration_at_ms) : null,
        rawPayload: payload,
      });
    }
    return c.json({ ok: true });
  });

  app.post("/v1/webhooks/stripe", async (c) => {
    const secret = webhookSecrets?.stripe;
    if (!secret) throw new ApiError("forbidden", "Stripe webhook secret not configured");
    const rawBody = await c.req.text();
    if (!verifyStripeSignature(rawBody, c.req.header("stripe-signature"), secret)) {
      throw new ApiError("unauthorized", "Invalid Stripe signature");
    }
    const event = JSON.parse(rawBody) as {
      id?: string;
      type?: string;
      data?: {
        object?: {
          id?: string;
          status?: string;
          client_reference_id?: string;
          metadata?: Record<string, string>;
          current_period_end?: number;
          items?: { data?: { price?: { id?: string } }[] };
        };
      };
    };
    const obj = event.data?.object;
    const userId = obj?.metadata?.userId ?? obj?.client_reference_id;
    if (userId && obj) {
      const statusRaw = obj.status ?? (event.type === "customer.subscription.deleted" ? "canceled" : "active");
      const status: "trialing" | "active" | "grace" | "expired" | "canceled" =
        statusRaw === "trialing"
          ? "trialing"
          : statusRaw === "past_due"
            ? "grace"
            : statusRaw === "canceled" || statusRaw === "unpaid"
              ? "canceled"
              : "active";
      await upsertSubscription(db, valkey, {
        userId,
        source: "stripe",
        externalId: obj.id ?? event.id ?? null,
        productId: obj.items?.data?.[0]?.price?.id ?? obj.metadata?.productId ?? "ripe_pro_web",
        status,
        expiresAt: obj.current_period_end ? new Date(obj.current_period_end * 1000) : null,
        rawPayload: event,
      });
    }
    return c.json({ ok: true });
  });

  app.post("/v1/webhooks/razorpay", async (c) => {
    const secret = webhookSecrets?.razorpay;
    if (!secret) throw new ApiError("forbidden", "Razorpay webhook secret not configured");
    const rawBody = await c.req.text();
    if (!verifyHmacHex(rawBody, c.req.header("x-razorpay-signature"), secret)) {
      throw new ApiError("unauthorized", "Invalid Razorpay signature");
    }
    const event = JSON.parse(rawBody) as {
      event?: string;
      payload?: {
        payment?: { entity?: { id?: string; notes?: Record<string, string | undefined> } };
        subscription?: {
          entity?: { id?: string; plan_id?: string; current_end?: number; notes?: Record<string, string | undefined> };
        };
      };
    };
    const sub = event.payload?.subscription?.entity;
    const payment = event.payload?.payment?.entity;
    const notes = sub?.notes ?? payment?.notes;
    const userId = notes?.userId;
    if (userId) {
      const canceled = event.event === "subscription.cancelled" || event.event === "subscription.halted";
      const expiresAt = sub?.current_end
        ? new Date(sub.current_end * 1000)
        : new Date(Date.now() + 365 * 86_400_000);
      await upsertSubscription(db, valkey, {
        userId,
        source: "razorpay",
        externalId: sub?.id ?? payment?.id ?? null,
        productId: sub?.plan_id ?? notes.productId ?? "healthos_india_prepaid_annual_v1",
        status: canceled ? "canceled" : "active",
        expiresAt,
        rawPayload: event,
      });
    }
    return c.json({ ok: true });
  });
}
