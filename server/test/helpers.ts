import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { AuthResponse } from "../../shared/api";
import type { IdTokenVerifier } from "../src/auth/idTokens";
import type { Ai } from "../src/ai/model";
import { createApp } from "../src/app";
import { openDb } from "../src/db/client";
import loadFoodStore from "../src/food/fdc/loadStore";
import { loadIndiaStore } from "../src/food/india/indiaStore";
import { ApiError } from "../src/http";
import { createAccountService } from "../src/services/accounts";
import type { RecipeLibrary } from "../src/plans/recipes/recipeLibrary";
import { createLookupCache } from "../src/services/cache";
import { createFoodService } from "../src/services/foods";
import { createPhotoStore } from "../src/services/photos";
import { createSubscriptionService, type Entitlement } from "../src/services/subscriptions";
import { createSyncService } from "../src/services/sync";

const JWT_SECRET = "test-secret-at-least-16-chars";
const foodDb = loadFoodStore(path.join(import.meta.dirname, "..", "data", "food"));
const indiaDb = loadIndiaStore(path.join(import.meta.dirname, "..", "data", "food"));

/** A model stand-in: answers from `replies` in order, or fails like an unreachable model. */
export function fakeAi(replies: unknown[] = []): Ai & { prompts: string[] } {
  const prompts: string[] = [];
  return {
    prompts,
    json(prompt) {
      prompts.push(prompt);
      if (replies.length === 0) return Promise.reject(new ApiError("ai_unavailable", "fake model is down"));
      return Promise.resolve(replies.shift());
    },
  };
}

/**
 * Stands in for Apple / Google: an ID token is `fake|<sub>|<email>|<verified>`
 * (email may be empty). Anything else is rejected like a forged token.
 */
export const fakeIdTokens: IdTokenVerifier = (provider, idToken) => {
  const [tag, subject, email, verified] = idToken.split("|");
  if (tag !== "fake" || !subject) {
    return Promise.reject(new ApiError("invalid_token", "That sign-in didn't go through. Try again."));
  }
  return Promise.resolve({ provider, subject, email: email || null, emailVerified: verified === "1" });
};

export const WEBHOOK_AUTH = "Bearer test-webhook-secret";

export async function makeServer(
  ai: Ai = fakeAi(),
  options: {
    freePhotosPerDay?: number;
    freeForAll?: boolean;
    recipeLibrary?: RecipeLibrary;
    dailyModelCap?: number;
    minAppVersion?: string;
    /** A separate model for photos (ISS-053). */
    photoAi?: Ai;
    scalePortions?: boolean;
  } = {}
) {
  const { db, close } = await openDb({ pgliteDir: "memory://" });
  const { store } = await foodDb;
  const india = await indiaDb;
  const codes = new Map<string, string>();
  const photoDir = await mkdtemp(path.join(tmpdir(), "ripe-photos-"));
  /** What the fake RevenueCat reports, by app user id. */
  const entitlements = new Map<string, Entitlement>();

  const cache = createLookupCache(db);
  const app = createApp({
    db,
    ai,
    minAppVersion: options.minAppVersion,
    legalContactEmail: "privacy@example.com",
    jwtSecret: JWT_SECRET,
    accounts: createAccountService({
      db,
      jwtSecret: JWT_SECRET,
      mailer: (to, code) => {
        codes.set(to, code);
        return Promise.resolve();
      },
      verifyIdToken: fakeIdTokens,
    }),
    foods: createFoodService({ store, india, ai, photoAi: options.photoAi, scalePortions: options.scalePortions, cache }),
    cache,
    recipeLibrary: options.recipeLibrary,
    photos: createPhotoStore({ db, directory: photoDir }),
    sync: createSyncService(db),
    subscriptions: createSubscriptionService({
      db,
      fetchEntitlement: (userId) => Promise.resolve(entitlements.get(userId) ?? null),
      freeAllowance: { photo: options.freePhotosPerDay ?? 3 },
      freeForAll: options.freeForAll,
      dailyModelCap: options.dailyModelCap,
    }),
    revenueCatWebhookAuth: WEBHOOK_AUTH,
  });

  async function call(
    method: string,
    url: string,
    options: { token?: string; body?: unknown; authorization?: string } = {}
  ) {
    const headers: Record<string, string> = {};
    if (options.token) headers.Authorization = `Bearer ${options.token}`;
    if (options.authorization) headers.Authorization = options.authorization;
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

  async function guest(): Promise<AuthResponse> {
    const res = await call("POST", "/v1/auth/guest");
    return res.json as AuthResponse;
  }

  return { app, call, guest, codes, entitlements, close };
}
