import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, test } from "node:test";
import { eq } from "drizzle-orm";
import { aiUsageLedger, foodReports, foodRequests, lookupCache, mealCorrections, photos, session, user, verification } from "../src/db/schema";
import { purgeExpiredLookupCache } from "../src/services/cache";
import { checkGlobalDailyAiBudget, flushAiUsageBuffer, recordAiUsage } from "../src/services/entitlements";
import { AUDIT_RETENTION_DAYS, purgeExpiredAuthRows, purgeOldAuditRows } from "../src/services/maintenance";
import { createPhotoStore, PHOTO_RETENTION_DAYS, PHOTO_RETENTION_MS } from "../src/services/photos";
import type { ValkeyClient } from "../src/services/valkey";
import { openTestDb } from "./helpers";

function memoryValkeyList(): { client: ValkeyClient; queue: string[] } {
  const queue: string[] = [];
  const client = {
    rpush(_key: string, val: string) {
      queue.push(val);
      return Promise.resolve(queue.length);
    },
    lrange(_key: string, start: number, stop: number) {
      return Promise.resolve(queue.slice(start, stop + 1));
    },
    ltrim(_key: string, start: number) {
      queue.splice(0, start);
      return Promise.resolve("OK");
    },
  } as unknown as ValkeyClient;
  return { client, queue };
}

describe("maintenance, photo 7-day TTL, lookup_cache purge & buffered usage", () => {
  test("buffers AI usage in Valkey and flushes batch to Postgres", async () => {
    const { db, close } = await openTestDb();
    const { client, queue } = memoryValkeyList();

    await recordAiUsage({ db, valkey: client, endpoint: "/v1/analyze/text", model: "gemini" });
    await recordAiUsage({ db, valkey: client, endpoint: "/v1/products/swaps", model: "gemini" });
    assert.equal(queue.length, 2);
    assert.equal((await db.select().from(aiUsageLedger)).length, 0);

    const flushed = await flushAiUsageBuffer(db, client);
    assert.equal(flushed, 2);
    assert.equal(queue.length, 0);
    assert.equal((await db.select().from(aiUsageLedger)).length, 2);
    await close();
  });

  test("enforces 7-day expiry on photo load and purges expired photos & lookup_cache rows", async () => {
    const { db, close } = await openTestDb();
    assert.equal(PHOTO_RETENTION_DAYS, 7);
    const dir = await mkdtemp(path.join(tmpdir(), "ripe-photos-ttl-"));
    const store = createPhotoStore({ db, directory: dir });

    const oldId = await store.save(new Uint8Array([1, 2, 3, 4]), "image/jpeg");
    const freshId = await store.save(new Uint8Array([5, 6, 7, 8]), "image/jpeg");
    const expiredDate = new Date(Date.now() - PHOTO_RETENTION_MS - 60_000);

    await db.update(photos).set({ createdAt: expiredDate }).where(eq(photos.id, oldId));
    await db.insert(lookupCache).values([
      { key: "old-key", value: { ok: 1 }, createdAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000) },
      { key: "fresh-key", value: { ok: 2 }, createdAt: new Date() },
    ]);

    assert.equal(await store.load(oldId), null);
    assert.ok(await store.load(freshId));

    const purgedPhotos = await store.purgeExpired();
    const purgedCache = await purgeExpiredLookupCache(db);
    assert.equal(purgedPhotos, 1);
    assert.equal(purgedCache, 1);
    assert.equal((await db.select().from(photos)).length, 1);
    assert.equal((await db.select().from(lookupCache)).length, 1);
    await close();
  });

  test("purges >90d audit rows and enforces global daily AI circuit breaker", async () => {
    const { db, close } = await openTestDb();
    const oldDate = new Date(Date.now() - (AUDIT_RETENTION_DAYS + 2) * 24 * 60 * 60 * 1000);
    await db.insert(foodRequests).values([
      { name: "Old dish", createdAt: oldDate },
      { name: "Fresh dish", createdAt: new Date() },
    ]);
    await db.insert(mealCorrections).values([
      { original: [], correction: "old", result: [], method: "rules", createdAt: oldDate },
    ]);
    const report = { foodSource: "usda", foodId: "1", issue: "other" };
    await db.insert(foodReports).values([
      { ...report, foodName: "Old report", createdAt: oldDate },
      { ...report, foodName: "Fresh report" },
    ]);
    const deleted = await purgeOldAuditRows(db);
    assert.equal(deleted, 3);
    assert.deepEqual((await db.select().from(foodReports)).map((r) => r.foodName), ["Fresh report"]);
    assert.equal((await db.select().from(foodRequests)).length, 1);

    await db.insert(user).values({ id: "u_maint", name: "Maint", email: "maint@example.com" });
    await db.insert(session).values([
      { id: "s_old", token: "tok_old", userId: "u_maint", expiresAt: new Date(Date.now() - 60_000) },
      { id: "s_new", token: "tok_new", userId: "u_maint", expiresAt: new Date(Date.now() + 60_000) },
    ]);
    await db.insert(verification).values([
      { id: "v_old", identifier: "maint@example.com", value: "123456", expiresAt: new Date(Date.now() - 60_000) },
    ]);
    const purgedAuth = await purgeExpiredAuthRows(db);
    assert.equal(purgedAuth, 2);
    assert.equal((await db.select().from(session)).length, 1);
    assert.equal((await db.select().from(verification)).length, 0);

    let count = 0;
    const valkey = {
      incr: () => Promise.resolve(++count),
      expire: () => Promise.resolve(1),
    } as unknown as ValkeyClient;

    await checkGlobalDailyAiBudget({ valkey, limit: 2 });
    await checkGlobalDailyAiBudget({ valkey, limit: 2 });
    await assert.rejects(
      () => checkGlobalDailyAiBudget({ valkey, limit: 2 }),
      (err: unknown) => typeof err === "object" && err !== null && "code" in err && err.code === "ai_unavailable",
    );
    await close();
  });
});
