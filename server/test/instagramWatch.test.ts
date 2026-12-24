import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Ai } from "../src/ai/model";
import type { LookupCache } from "../src/services/cache";
import {
  createInstagramWatchService,
  detectImageMediaType,
  isValidMp4Header,
} from "../src/services/instagramWatch";

function memoryCache(): LookupCache & { store: Map<string, unknown> } {
  const store = new Map<string, unknown>();
  return {
    store,
    get<T>(key: string) {
      return Promise.resolve((store.get(key) as T | undefined) ?? null);
    },
    set(key: string, value: unknown) {
      store.set(key, value);
      return Promise.resolve();
    },
  };
}

describe("Instagram media header validators", () => {
  it("accepts valid MP4 ftyp magic bytes and rejects junk", () => {
    const valid = new Uint8Array([0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
    assert.equal(isValidMp4Header(valid), true);
    assert.equal(isValidMp4Header(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x00, 0x00, 0x00])), false);
    assert.equal(isValidMp4Header(new Uint8Array([1, 2, 3])), false);
  });

  it("detects JPEG, PNG, and WebP magic bytes", () => {
    assert.equal(detectImageMediaType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
    assert.equal(detectImageMediaType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "image/png");
    assert.equal(
      detectImageMediaType(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50])),
      "image/webp",
    );
    assert.equal(detectImageMediaType(new Uint8Array([0x47, 0x49, 0x46, 0x38])), null);
  });
});

describe("createInstagramWatchService", () => {
  it("classifies & caches a recipe Reel, then serves viral hits with 0 AI calls", async () => {
    const cache = memoryCache();
    let calls = 0;
    const ai: Ai = {
      json() {
        calls++;
        return Promise.resolve({
          kind: "recipe",
          recipe: {
            name: "Paneer Bhurji Wrap",
            prepMinutes: 5,
            cookMinutes: 10,
            ingredients: [
              { name: "Paneer", quantity: "100", unit: "g", gramsEstimate: 100, kcal: 265, protein: 18, carbs: 4, fat: 20, allergens: ["dairy"] },
              { name: "Whole wheat roti", quantity: "1", unit: "pc", gramsEstimate: 45, kcal: 120, protein: 4, carbs: 22, fat: 2, allergens: ["gluten"] },
            ],
            steps: ["Crumble paneer and sauté with spices.", "Wrap inside warm roti."],
            tips: [],
          },
        });
      },
    };
    const service = createInstagramWatchService({
      ai,
      cache,
      fetchEmbedHtml: () => Promise.resolve("<html>Log in to Instagram</html>"),
    });

    const url = "https://www.instagram.com/reel/RECIPE123/?igsh=abc";
    const miss = await service.lookup({ url });
    assert.equal(miss.status, "miss");
    assert.equal(miss.needsClientMedia, true);

    const analyzed = await service.analyze({
      url,
      caption: "Paneer bhurji wrap recipe",
      mediaType: "video",
    });
    assert.equal(analyzed.status, "ok");
    if (analyzed.kind === "recipe") {
      assert.equal(analyzed.sourceBasis, "instagram_video");
      assert.equal(analyzed.recipe.name, "Paneer Bhurji Wrap");
      assert.equal(analyzed.cacheHit, false);
    } else {
      assert.fail("Expected ok recipe result");
    }
    assert.equal(calls, 1);

    const hit = await service.lookup({ url });
    assert.equal(hit.status, "ok");
    if (hit.kind === "recipe") {
      assert.equal(hit.cacheHit, true);
    } else {
      assert.fail("Expected cached recipe hit");
    }
    assert.equal(calls, 1);
  });

  it("classifies a workout Reel without storing user profile fields in global cache", async () => {
    const cache = memoryCache();
    const ai: Ai = {
      json() {
        return Promise.resolve({
          kind: "workout",
          workout: {
            title: "Quick Push Day",
            exercises: [
              { rawName: "Push-Up", sets: 3, reps: "12" },
              { rawName: "Dumbbell Shoulder Press", sets: 3, reps: "10" },
            ],
            claims: [],
          },
        });
      },
    };
    const service = createInstagramWatchService({
      ai,
      cache,
      fetchEmbedHtml: () => Promise.resolve(""),
    });

    const res = await service.analyze({
      url: "https://www.instagram.com/reels/WORK999/",
      caption: "Quick push day",
      mediaType: "images",
      images: [{ data: new Uint8Array([0xff, 0xd8, 0xff]), mediaType: "image/jpeg" }],
    });
    assert.equal(res.status, "ok");
    if (res.kind === "workout") {
      assert.equal(res.sourceBasis, "instagram_carousel");
      assert.equal(res.workout.exercises.length, 2);
    } else {
      assert.fail("Expected ok workout result");
    }
    const rawCached = cache.store.get("ig-watch:v1:WORK999") as Record<string, unknown>;
    assert.ok(rawCached);
    assert.equal("injuries" in rawCached, false);
    assert.equal("allergies" in rawCached, false);
  });

  it("returns neither for non-fitness Reels and caches briefly", async () => {
    const cache = memoryCache();
    let calls = 0;
    const ai: Ai = {
      json() {
        calls++;
        return Promise.resolve({
          kind: "neither",
          neitherReason: "Travel vlog with no recipe or workout.",
        });
      },
    };
    const service = createInstagramWatchService({
      ai,
      cache,
      fetchEmbedHtml: () => Promise.resolve(""),
    });

    const first = await service.analyze({
      url: "https://www.instagram.com/reel/VLOG777/",
      caption: "My weekend trip to Goa sunset beach",
      mediaType: "caption_only",
    });
    assert.equal(first.status, "neither");
    const second = await service.lookup({ url: "https://www.instagram.com/reel/VLOG777/" });
    assert.equal(second.status, "neither");
    assert.equal(calls, 1);
  });

  it("rejects non-Instagram URLs and respects enabled=false", async () => {
    const cache = memoryCache();
    const service = createInstagramWatchService({
      ai: { json: () => Promise.resolve({}) },
      cache,
      enabled: false,
    });
    await assert.rejects(() => service.lookup({ url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" }));
    const paused = await service.lookup({ url: "https://www.instagram.com/reel/PAUSE1/" });
    assert.equal(paused.status, "needs_input");
  });
});
