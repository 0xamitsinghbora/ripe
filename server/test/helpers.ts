import { mkdtemp } from "node:fs/promises";
import { after } from "node:test";
import { tmpdir } from "node:os";
import path from "node:path";
import { sql } from "drizzle-orm";
import type { Ai } from "../src/ai/model";
import { createApp } from "../src/app";
import { createAuth } from "../src/auth/auth";
import type { TrustedProxy } from "../src/clientIp";
import { openDb, type DbHandle } from "../src/db/client";
import { createFreshDatabase, dropDatabase } from "../src/db/ephemeral";
import loadFoodStore from "../src/food/fdc/loadStore";
import { loadIndiaStore } from "../src/food/india/indiaStore";
import { ApiError } from "../src/http";
import type { RecipeLibrary } from "../src/plans/recipes/recipeLibrary";
import { createLookupCache } from "../src/services/cache";
import { createFoodService } from "../src/services/foods";
import { createPhotoStore } from "../src/services/photos";

const foodDb = loadFoodStore(path.join(import.meta.dirname, "..", "data", "food"));
const indiaDb = loadIndiaStore(path.join(import.meta.dirname, "..", "data", "food"));

const baseDbUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || "postgres://ripe:ripe@localhost:5432/ripe";
const testDbName = `ripe_test_${process.pid}`;
let testDbUrlPromise: Promise<string> | null = null;

async function ensureTestDbUrl(): Promise<string> {
  testDbUrlPromise ??= createFreshDatabase(baseDbUrl, testDbName);
  return testDbUrlPromise;
}

after(async () => {
  if (!testDbUrlPromise) return;
  try {
    await testDbUrlPromise;
  } catch {
    // Ignore setup errors during teardown.
  }
  try {
    await dropDatabase(baseDbUrl, testDbName);
  } catch {
    // Ignore cleanup errors during teardown.
  }
});

/** Opens a clean, migrated PostgreSQL database isolated to this test process. */
export async function openTestDb(): Promise<DbHandle> {
  const url = await ensureTestDbUrl();
  const handle = await openDb(url, { runMigrations: true });
  await handle.db.execute(
    sql`TRUNCATE TABLE "mcp_inbox_items", "mcp_oauth_tokens", "mcp_oauth_clients", "skin_check_ins", "progress_photos", "ota_updates", "ota_assets", "family_members", "families", "quota_tombstones", "quota_usage", "ai_usage_ledger", "user_sync_state", "subscriptions", "food_reports", "food_requests", "lookup_cache", "meal_corrections", "photo_blobs", "photos", "verification", "account", "session", "user" RESTART IDENTITY CASCADE`,
  );
  return handle;
}

/** A model stand-in: answers from `replies` in order, or fails like an unreachable model. */
export function fakeAi(replies: unknown[] = []): Ai & { prompts: string[] } {
  const prompts: string[] = [];
  return {
    prompts,
    json(prompt, options) {
      prompts.push(options?.systemInstruction ? `${options.systemInstruction}\n\n${prompt}` : prompt);
      if (replies.length === 0) return Promise.reject(new ApiError("ai_unavailable", "fake model is down"));
      return Promise.resolve(replies.shift());
    },
  };
}

export async function makeServer(
  ai: Ai = fakeAi(),
  options: {
    recipeLibrary?: RecipeLibrary;
    minAppVersion?: string;
    /** A separate model for photos. */
    photoAi?: Ai;
    scalePortions?: boolean;
    trustedProxy?: TrustedProxy;
  } = {}
) {
  const { db, close } = await openTestDb();
  const { store } = await foodDb;
  const india = await indiaDb;
  const photoDir = await mkdtemp(path.join(tmpdir(), "ripe-photos-"));

  const cache = createLookupCache(db);
  const auth = createAuth({
    db,
    secret: "ripe-test-secret-for-unit-tests-only-32bytes",
    baseURL: "http://localhost:8000",
  });
  const app = createApp({
    db,
    ai,
    auth,
    minAppVersion: options.minAppVersion,
    trustedProxy: options.trustedProxy,
    foods: createFoodService({ store, india, ai, photoAi: options.photoAi, scalePortions: options.scalePortions, cache }),
    cache,
    recipeLibrary: options.recipeLibrary,
    photos: createPhotoStore({ db, directory: photoDir }),
  });

  async function call(
    method: string,
    url: string,
    options: { body?: unknown; headers?: Record<string, string> } = {}
  ) {
    const headers: Record<string, string> = { ...options.headers };
    let body: FormData | string | undefined;
    if (options.body instanceof FormData) {
      body = options.body;
    } else if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(options.body);
    }
    const response = await app.request(url, { method, headers, body });
    const text = await response.text();
    const isJson = response.headers.get("content-type")?.includes("json") ?? false;
    return { status: response.status, json: text && isJson ? (JSON.parse(text)) : null, text };
  }

  return { app, call, cache, close };
}
