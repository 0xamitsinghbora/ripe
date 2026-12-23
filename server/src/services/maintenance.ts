import { lt } from "drizzle-orm";
import { DAY_MS, HOUR_MS } from "../../../shared/math";
import type { Db } from "../db/client";
import { aiUsageLedger, foodReports, foodRequests, mealCorrections, session, verification } from "../db/schema";
import { purgeExpiredLookupCache } from "./cache";
import { flushAiUsageBuffer } from "./entitlements";
import type { PhotoStore } from "./photos";
import type { ValkeyClient } from "./valkey";

const CLEANUP_INTERVAL_MS = 6 * HOUR_MS;
const FLUSH_INTERVAL_MS = 5 * 60 * 1000;
export const AUDIT_RETENTION_DAYS = 90;

/** Prunes expired auth sessions and verification/OTP tokens from Postgres. */
export async function purgeExpiredAuthRows(db: Db, nowMs = Date.now()): Promise<number> {
  const cutoff = new Date(nowMs);
  const [sessions, verifications] = await Promise.all([
    db.delete(session).where(lt(session.expiresAt, cutoff)).returning({ id: session.id }),
    db.delete(verification).where(lt(verification.expiresAt, cutoff)).returning({ id: verification.id }),
  ]);
  return sessions.length + verifications.length;
}

/** Prunes old telemetry/correction rows (>90 days) so Postgres stays lean at scale. */
export async function purgeOldAuditRows(db: Db, nowMs = Date.now()): Promise<number> {
  const cutoff = new Date(nowMs - AUDIT_RETENTION_DAYS * DAY_MS);
  const [corr, reqs, reports, ledger] = await Promise.all([
    db.delete(mealCorrections).where(lt(mealCorrections.createdAt, cutoff)).returning({ id: mealCorrections.id }),
    db.delete(foodRequests).where(lt(foodRequests.createdAt, cutoff)).returning({ id: foodRequests.id }),
    db.delete(foodReports).where(lt(foodReports.createdAt, cutoff)).returning({ id: foodReports.id }),
    db.delete(aiUsageLedger).where(lt(aiUsageLedger.createdAt, cutoff)).returning({ id: aiUsageLedger.id }),
  ]);
  return corr.length + reqs.length + reports.length + ledger.length;
}

/**
 * Periodically prunes expired (>7d) photos, expired (`>30d`) `lookup_cache` rows,
 * expired auth sessions/verifications, old audit logs (>90d), and flushes Valkey-buffered `ai_usage_ledger` batches into Postgres.
 */
export function startBackgroundMaintenance(deps: {
  db: Db;
  valkey?: ValkeyClient | null;
  photos: PhotoStore;
  cleanupIntervalMs?: number;
  flushIntervalMs?: number;
}): { runMaintenanceOnce: () => Promise<void>; stop: () => Promise<void> } {
  const { db, valkey, photos } = deps;

  const runMaintenanceOnce = async () => {
    await Promise.all([
      photos.purgeExpired().catch((err: unknown) => {
        console.error("[maintenance] photo purge failed", err);
      }),
      photos.purgeOrphanPresigns().catch((err: unknown) => {
        console.error("[maintenance] orphan presign purge failed", err);
      }),
      purgeExpiredLookupCache(db).catch((err: unknown) => {
        console.error("[maintenance] lookup_cache purge failed", err);
      }),
      purgeExpiredAuthRows(db).catch((err: unknown) => {
        console.error("[maintenance] auth row purge failed", err);
      }),
      purgeOldAuditRows(db).catch((err: unknown) => {
        console.error("[maintenance] audit row purge failed", err);
      }),
      flushAiUsageBuffer(db, valkey),
    ]);
  };

  const cleanupTimer = setInterval(() => {
    void runMaintenanceOnce();
  }, deps.cleanupIntervalMs ?? CLEANUP_INTERVAL_MS);
  cleanupTimer.unref();

  const flushTimer = valkey
    ? setInterval(() => {
        void flushAiUsageBuffer(db, valkey);
      }, deps.flushIntervalMs ?? FLUSH_INTERVAL_MS)
    : null;
  flushTimer?.unref();

  return {
    runMaintenanceOnce,
    async stop() {
      clearInterval(cleanupTimer);
      if (flushTimer) clearInterval(flushTimer);
      await flushAiUsageBuffer(db, valkey);
    },
  };
}
