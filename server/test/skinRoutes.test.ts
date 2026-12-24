import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type {
  ProgressPhotosListResponse,
  ProgressPhotoSummary,
  SkinCheckInsResponse,
  SkinIngredientAnalysisResponse,
  SkinPhotoAnalysisResponse,
} from "../../shared/api";
import { SKIN_DERM_LINE } from "../../shared/skin/skinSafety";
import { createApp } from "../src/app";
import type { RipeAuth } from "../src/auth/auth";
import { loadEnv } from "../src/env";
import type { LookupCache } from "../src/services/cache";
import { getQuotaSnapshot } from "../src/services/entitlements";
import type { FoodService } from "../src/services/foods";
import type { PhotoStore } from "../src/services/photos";
import { createProgressPhotoStore } from "../src/services/progressPhotos";
import { user as userTable } from "../src/db/schema";
import { fakeAi, openTestDb } from "./helpers";

// Minimal valid 16-byte JPEG header for magic-byte validation tests.
const VALID_JPEG = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48,
]);

function makeFakeAuth(): RipeAuth {
  return {
    handler: () => Promise.resolve(new Response("ok")),
    api: {
      getSession: ({ headers }: { headers: Headers }) => {
        const authz = headers.get("authorization");
        if (authz === "Bearer tok_a") {
          return Promise.resolve({
            session: { token: "tok_a" },
            user: { id: "u_a", email: "a@example.com", name: "Alice", region: "IN", createdAt: new Date() },
          });
        }
        if (authz === "Bearer tok_b") {
          return Promise.resolve({
            session: { token: "tok_b" },
            user: { id: "u_b", email: "b@example.com", name: "Bob", region: "IN", createdAt: new Date() },
          });
        }
        return Promise.resolve(null);
      },
    },
  } as unknown as RipeAuth;
}

async function makeSkinTestEnv(aiReplies: unknown[]) {
  const { db, close } = await openTestDb();
  await db.insert(userTable).values([
    { id: "u_a", name: "Alice", email: "a@example.com", region: "IN" },
    { id: "u_b", name: "Bob", email: "b@example.com", region: "IN" },
  ]);
  const ai = fakeAi(aiReplies);
  const progressPhotos = createProgressPhotoStore({ db });
  const app = createApp({
    db,
    ai,
    foods: {} as FoodService,
    photos: { deleteUserPhotos: () => Promise.resolve(0) } as unknown as PhotoStore,
    progressPhotos,
    auth: makeFakeAuth(),
    authRequired: true,
    cache: { get: () => Promise.resolve(undefined), set: () => Promise.resolve() } as unknown as LookupCache,
  });
  return { app, ai, db, close };
}

function photoForm(bytes: Uint8Array, mime = "image/jpeg", extra?: Record<string, string>) {
  const form = new FormData();
  form.set("photo", new File([bytes], "skin.jpg", { type: mime }));
  if (extra) {
    for (const [k, v] of Object.entries(extra)) form.set(k, v);
  }
  return form;
}

describe("skinRoutes (Phase 2)", () => {
  test("requires authentication on check-in and progress photo endpoints", async () => {
    const env = await makeSkinTestEnv([]);
    try {
      const list = await env.app.request("/v1/skin/check-ins");
      assert.equal(list.status, 401);

      const upload = await env.app.request("/v1/skin/analyze/photo", {
        method: "POST",
        body: photoForm(VALID_JPEG),
      });
      assert.equal(upload.status, 401);

      const img = await env.app.request("/v1/progress-photos/00000000-0000-4000-8000-000000000001");
      assert.equal(img.status, 401);
    } finally {
      await env.close();
    }
  });

  test("rejects spoofed image bytes cleanly with 400", async () => {
    const env = await makeSkinTestEnv([]);
    try {
      const res = await env.app.request("/v1/skin/analyze/photo", {
        method: "POST",
        headers: { Authorization: "Bearer tok_a" },
        body: photoForm(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]), "image/jpeg"),
      });
      assert.equal(res.status, 400);
      assert.equal(env.ai.prompts.length, 0);
    } finally {
      await env.close();
    }
  });

  test("returns retake hint without saving a photo or consuming quota when photoQuality is not ok", async () => {
    const env = await makeSkinTestEnv([
      { photoQuality: "dark", summary: "Too dark to read.", redFlags: [] },
    ]);
    try {
      const res = await env.app.request("/v1/skin/analyze/photo", {
        method: "POST",
        headers: { Authorization: "Bearer tok_a" },
        body: photoForm(VALID_JPEG),
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as SkinPhotoAnalysisResponse;
      assert.equal(body.photoQuality, "dark");
      assert.equal(body.checkInId, null);
      assert.equal(body.progressPhotoId, null);
      assert.ok(body.qualityHint && body.qualityHint.length > 0);

      const quota = await getQuotaSnapshot({
        db: env.db,
        user: { id: "u_a", email: "a@example.com", name: "Alice", region: "IN", createdAt: new Date() },
      });
      assert.equal(quota.used, 0);
    } finally {
      await env.close();
    }
  });

  test("sanitizes Rx/diagnosis phrasing, escalates red flags, enforces IDOR isolation, and deletes cleanly", async () => {
    const env = await makeSkinTestEnv([
      {
        photoQuality: "ok",
        observations: {
          oiliness: "mild",
          dryness: "none",
          visibleBreakouts: "moderate",
          redness: "mild",
          unevenTone: "none",
        },
        suggestedConcerns: ["acne", "oily"],
        confidence: 1.4,
        summary: "Mild shine is visible. You likely have cystic acne. Start tretinoin 0.05%.",
        redFlags: ["deep painful breakouts"],
      },
    ]);
    try {
      const upload = await env.app.request("/v1/skin/analyze/photo", {
        method: "POST",
        headers: { Authorization: "Bearer tok_a" },
        body: photoForm(VALID_JPEG, "image/jpeg", {
          zone: "cheeks",
          currentConcerns: JSON.stringify(["acne"]),
        }),
      });
      assert.equal(upload.status, 200);
      const body = (await upload.json()) as SkinPhotoAnalysisResponse;
      assert.equal(body.photoQuality, "ok");
      assert.ok(body.checkInId);
      assert.ok(body.progressPhotoId);
      assert.equal(body.escalateToDerm, true);
      assert.equal(body.confidence, 1);
      assert.equal(body.disclaimer, SKIN_DERM_LINE);
      assert.doesNotMatch(body.summary, /tretinoin|cystic acne/i);
      assert.match(body.summary, /Mild shine/i);

      // Owner Alice can read her check-in and progress photo.
      const ownList = await env.app.request("/v1/skin/check-ins", {
        headers: { Authorization: "Bearer tok_a" },
      });
      assert.equal(ownList.status, 200);
      const ownData = (await ownList.json()) as SkinCheckInsResponse;
      assert.equal(ownData.checkIns.length, 1);
      assert.equal(ownData.checkIns[0].id, body.checkInId);

      const ownImg = await env.app.request(`/v1/progress-photos/${body.progressPhotoId}`, {
        headers: { Authorization: "Bearer tok_a" },
      });
      assert.equal(ownImg.status, 200);
      assert.equal(ownImg.headers.get("content-type"), "image/jpeg");
      assert.match(ownImg.headers.get("cache-control") ?? "", /private/i);

      // Cross-user Bob is completely blocked (404 / empty list).
      const bobList = await env.app.request("/v1/skin/check-ins", {
        headers: { Authorization: "Bearer tok_b" },
      });
      const bobData = (await bobList.json()) as SkinCheckInsResponse;
      assert.equal(bobData.checkIns.length, 0);

      const bobImg = await env.app.request(`/v1/progress-photos/${body.progressPhotoId}`, {
        headers: { Authorization: "Bearer tok_b" },
      });
      assert.equal(bobImg.status, 404);

      const bobDel = await env.app.request(`/v1/skin/check-ins/${body.checkInId}`, {
        method: "DELETE",
        headers: { Authorization: "Bearer tok_b" },
      });
      assert.equal(bobDel.status, 404);

      // Owner Alice deletes the check-in, removing both row and photo.
      const aliceDel = await env.app.request(`/v1/skin/check-ins/${body.checkInId}`, {
        method: "DELETE",
        headers: { Authorization: "Bearer tok_a" },
      });
      assert.equal(aliceDel.status, 200);

      const afterImg = await env.app.request(`/v1/progress-photos/${body.progressPhotoId}`, {
        headers: { Authorization: "Bearer tok_a" },
      });
      assert.equal(afterImg.status, 404);
    } finally {
      await env.close();
    }
  });

  test("analyze/ingredients uses deterministic rules for JSON text and OCR+rules for photos", async () => {
    const env = await makeSkinTestEnv([
      { ingredients: ["Aqua", "Retinol", "Fragrance (Parfum)"] },
    ]);
    try {
      const textRes = await env.app.request("/v1/skin/analyze/ingredients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawText: "Aqua, Glycerin, Fragrance (Parfum)",
          concerns: ["sensitive"],
        }),
      });
      assert.equal(textRes.status, 200);
      assert.equal(env.ai.prompts.length, 0);
      const textBody = (await textRes.json()) as SkinIngredientAnalysisResponse;
      assert.equal(textBody.method, "rules");
      assert.equal(textBody.overallCaution, "high");

      const ocrRes = await env.app.request("/v1/skin/analyze/ingredients", {
        method: "POST",
        headers: { Authorization: "Bearer tok_a" },
        body: photoForm(VALID_JPEG, "image/jpeg", { maternity: "true" }),
      });
      assert.equal(ocrRes.status, 200);
      assert.equal(env.ai.prompts.length, 1);
      const ocrBody = (await ocrRes.json()) as SkinIngredientAnalysisResponse;
      assert.equal(ocrBody.method, "ocr_plus_rules");
      assert.equal(ocrBody.overallCaution, "high");
      assert.ok(ocrBody.items.some((i) => i.flags.includes("maternity_caution")));
    } finally {
      await env.close();
    }
  });

  test("progress-photos supports persistent body photo upload, listing, IDOR isolation, and delete", async () => {
    const env = await makeSkinTestEnv([]);
    try {
      const form = photoForm(VALID_JPEG, "image/jpeg", { kind: "body" });
      const created = await env.app.request("/v1/progress-photos", {
        method: "POST",
        headers: { Authorization: "Bearer tok_a" },
        body: form,
      });
      assert.equal(created.status, 201);
      const summary = (await created.json()) as ProgressPhotoSummary;
      assert.equal(summary.kind, "body");
      assert.equal(summary.contentType, "image/jpeg");

      // Owner Alice lists only her body photos.
      const ownList = await env.app.request("/v1/progress-photos?kind=body", {
        headers: { Authorization: "Bearer tok_a" },
      });
      assert.equal(ownList.status, 200);
      const ownBody = (await ownList.json()) as ProgressPhotosListResponse;
      assert.equal(ownBody.photos.length, 1);
      assert.equal(ownBody.photos[0].id, summary.id);

      // Cross-user Bob sees nothing and cannot delete Alice's photo.
      const bobList = await env.app.request("/v1/progress-photos?kind=body", {
        headers: { Authorization: "Bearer tok_b" },
      });
      const bobBody = (await bobList.json()) as ProgressPhotosListResponse;
      assert.equal(bobBody.photos.length, 0);

      const bobDel = await env.app.request(`/v1/progress-photos/${summary.id}`, {
        method: "DELETE",
        headers: { Authorization: "Bearer tok_b" },
      });
      assert.equal(bobDel.status, 404);

      // Owner Alice deletes cleanly.
      const aliceDel = await env.app.request(`/v1/progress-photos/${summary.id}`, {
        method: "DELETE",
        headers: { Authorization: "Bearer tok_a" },
      });
      assert.equal(aliceDel.status, 200);
      const after = await env.app.request(`/v1/progress-photos/${summary.id}`, {
        headers: { Authorization: "Bearer tok_a" },
      });
      assert.equal(after.status, 404);
    } finally {
      await env.close();
    }
  });

  test("loadEnv rejects PHOTO_STORAGE=s3 without S3_PROGRESS_BUCKET", () => {
    assert.throws(
      () =>
        loadEnv({
          NODE_ENV: "test",
          PHOTO_STORAGE: "s3",
          S3_BUCKET: "ripe-photos",
          S3_ACCESS_KEY_ID: "key",
          S3_SECRET_ACCESS_KEY: "secret",
        }),
      /S3_PROGRESS_BUCKET/,
    );
  });
});
