import { mkdtemp } from "node:fs/promises";
import type { TrustedProxy } from "../src/clientIp";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Ai } from "../src/ai/model";
import { createApp } from "../src/app";
import { openDb } from "../src/db/client";
import loadFoodStore from "../src/food/fdc/loadStore";
import { loadIndiaStore } from "../src/food/india/indiaStore";
import { ApiError } from "../src/http";
import type { RecipeLibrary } from "../src/plans/recipes/recipeLibrary";
import { createLookupCache } from "../src/services/cache";
import { createFoodService } from "../src/services/foods";
import { createPhotoStore } from "../src/services/photos";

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
  const { db, close } = await openDb({ pgliteDir: "memory://" });
  const { store } = await foodDb;
  const india = await indiaDb;
  const photoDir = await mkdtemp(path.join(tmpdir(), "ripe-photos-"));

  const cache = createLookupCache(db);
  const app = createApp({
    db,
    ai,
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
