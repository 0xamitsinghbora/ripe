import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, test } from "node:test";
import { eq } from "drizzle-orm";
import type { ProgressPhotosListResponse, SkinCheckInsResponse } from "../../shared/api";
import { createApp } from "../src/app";
import type { RipeAuth } from "../src/auth/auth";
import {
  mcpInboxItems,
  session as sessionTable,
  skinCheckIns,
  user as userTable,
} from "../src/db/schema";
import { setEveryonePro, upsertSubscription } from "../src/services/entitlements";
import type { FoodService } from "../src/services/foods";
import { createPhotoStore } from "../src/services/photos";
import { createProgressPhotoStore } from "../src/services/progressPhotos";
import { fakeAi, openTestDb } from "./helpers";

const VALID_JPEG = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48,
]);

const USERS = {
  tok_a: { id: "u_a", email: "a@example.com", name: "Alice", region: "IN" },
  tok_a2: { id: "u_a", email: "a@example.com", name: "Alice", region: "IN" },
  tok_b: { id: "u_b", email: "b@example.com", name: "Bob", region: "IN" },
  tok_b2: { id: "u_b", email: "b@example.com", name: "Bob", region: "IN" },
  tok_c: { id: "u_c", email: "c@example.com", name: "Cara", region: "US" },
} as const;

type TokenKey = keyof typeof USERS;

function makeMultiUserAuth(): RipeAuth {
  return {
    handler: () => Promise.resolve(new Response("ok")),
    api: {
      getSession: ({ headers }: { headers: Headers }) => {
        const raw = headers.get("authorization")?.replace(/^Bearer\s+/i, "") as TokenKey | undefined;
        if (!raw || !(raw in USERS)) return Promise.resolve(null);
        const u = USERS[raw];
        return Promise.resolve({
          session: { token: raw },
          user: { ...u, createdAt: new Date() },
        });
      },
    },
  } as unknown as RipeAuth;
}

async function setupIdorEnv() {
  setEveryonePro(false);
  const { db, close } = await openTestDb();
  const dir = await mkdtemp(path.join(tmpdir(), "ripe-idor-photos-"));
  const photos = createPhotoStore({ db, directory: dir });
  const progressPhotos = createProgressPhotoStore({ db });
  const app = createApp({
    db,
    ai: fakeAi(),
    foods: {} as FoodService,
    photos,
    progressPhotos,
    auth: makeMultiUserAuth(),
    authRequired: true,
    cache: { get: () => Promise.resolve(null), set: () => Promise.resolve() },
  });

  await db.insert(userTable).values([
    { id: "u_a", name: "Alice", email: "a@example.com", region: "IN" },
    { id: "u_b", name: "Bob", email: "b@example.com", region: "IN" },
    { id: "u_c", name: "Cara", email: "c@example.com", region: "US" },
  ]);

  const call = async (token: TokenKey | null, method: string, url: string, body?: unknown) => {
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
    let payload: FormData | string | undefined;
    if (body instanceof FormData) {
      payload = body;
    } else if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }
    const res = await app.request(url, { method, headers, body: payload });
    const text = await res.text();
    const isJson = res.headers.get("content-type")?.includes("json") ?? false;
    return { status: res.status, json: text && isJson ? (JSON.parse(text) as Record<string, unknown>) : null };
  };

  return { db, photos, progressPhotos, app, call, close };
}

describe("cross-user authorization / IDOR matrix", () => {
  test("rejects unauthenticated access across every protected user route", async () => {
    const env = await setupIdorEnv();
    try {
      const dummyUuid = "00000000-0000-4000-8000-000000000001";
      const endpoints: [string, string, unknown?][] = [
        ["GET", "/v1/me"],
        ["DELETE", "/v1/me"],
        ["POST", "/v1/auth/sessions/revoke-others"],
        ["GET", "/v1/sync/state"],
        ["PUT", "/v1/sync/state", { settings: { a: 1 } }],
        ["GET", "/v1/sync/inbox"],
        ["POST", "/v1/sync/inbox/ack", { ids: [dummyUuid] }],
        ["GET", `/v1/photos/${dummyUuid}`],
        ["POST", "/v1/photos/presign", { contentType: "image/jpeg", bytes: 100 }],
        ["GET", "/v1/progress-photos"],
        ["GET", `/v1/progress-photos/${dummyUuid}`],
        ["DELETE", `/v1/progress-photos/${dummyUuid}`],
        ["GET", "/v1/skin/check-ins"],
        ["DELETE", `/v1/skin/check-ins/${dummyUuid}`],
        ["GET", "/v1/family"],
        ["POST", "/v1/family", { name: "X", displayName: "X" }],
        ["GET", "/v1/family/prep?day=2026-12-25"],
        ["DELETE", "/v1/family/members/u_a"],
        ["POST", "/v1/family/invite/rotate"],
      ];
      for (const [method, url, body] of endpoints) {
        const res = await env.call(null, method, url, body);
        assert.equal(res.status, 401, `${method} ${url} should return 401 without auth`);
      }
    } finally {
      await env.close();
    }
  });

  test("isolates photos, progress photos, and skin check-ins between users", async () => {
    const env = await setupIdorEnv();
    try {
      const mealPhotoId = await env.photos.save(VALID_JPEG, "image/jpeg", "u_a");
      const progressId = await env.progressPhotos.save({
        userId: "u_a",
        kind: "body",
        bytes: VALID_JPEG,
        contentType: "image/jpeg",
      });
      const skinPhotoId = await env.progressPhotos.save({
        userId: "u_a",
        kind: "skin",
        bytes: VALID_JPEG,
        contentType: "image/jpeg",
      });
      const [checkIn] = await env.db
        .insert(skinCheckIns)
        .values({
          userId: "u_a",
          progressPhotoId: skinPhotoId,
          zone: "full_face",
          observations: { oiliness: "mild", dryness: "none", visibleBreakouts: "none", redness: "none", unevenTone: "none" },
          suggestedConcerns: ["acne"],
          redFlags: [],
          escalateToDerm: false,
          summary: "Clear skin.",
        })
        .returning({ id: skinCheckIns.id });

      // User B cannot read or delete User A's meal photo, progress photos, or skin check-in.
      assert.equal((await env.call("tok_b", "GET", `/v1/photos/${mealPhotoId}`)).status, 404);
      assert.equal((await env.call("tok_a", "GET", `/v1/photos/${mealPhotoId}`)).status, 200);

      const bList = (await env.call("tok_b", "GET", "/v1/progress-photos")).json as unknown as ProgressPhotosListResponse;
      assert.equal(bList.photos.length, 0);
      assert.equal((await env.call("tok_b", "GET", `/v1/progress-photos/${progressId}`)).status, 404);
      assert.equal((await env.call("tok_b", "DELETE", `/v1/progress-photos/${progressId}`)).status, 404);
      assert.equal((await env.call("tok_a", "GET", `/v1/progress-photos/${progressId}`)).status, 200);

      const bCheckIns = (await env.call("tok_b", "GET", "/v1/skin/check-ins")).json as unknown as SkinCheckInsResponse;
      assert.equal(bCheckIns.checkIns.length, 0);
      assert.equal((await env.call("tok_b", "DELETE", `/v1/skin/check-ins/${checkIn.id}`)).status, 404);

      // User A's check-in and linked skin photo remain intact.
      const aCheckIns = (await env.call("tok_a", "GET", "/v1/skin/check-ins")).json as unknown as SkinCheckInsResponse;
      assert.equal(aCheckIns.checkIns.length, 1);
      assert.equal((await env.call("tok_a", "GET", `/v1/progress-photos/${skinPhotoId}`)).status, 200);
    } finally {
      await env.close();
    }
  });

  test("isolates sync state, inbox items, entitlement, and session revocation", async () => {
    const env = await setupIdorEnv();
    try {
      await upsertSubscription(env.db, null, {
        userId: "u_a",
        source: "stripe",
        externalId: "sub_a",
        productId: "ripe_annual",
        status: "active",
        expiresAt: new Date(Date.now() + 86_400_000),
        rawPayload: {},
      });

      await env.call("tok_a", "PUT", "/v1/sync/state", {
        profile: { secretMarker: "alice-only" },
        healthMarkers: [{ id: "hm_1", key: "fasting_glucose", value: 91, at: Date.now() }],
      });
      await env.call("tok_b", "PUT", "/v1/sync/state", {
        profile: { secretMarker: "bob-only" },
      });

      const aState = await env.call("tok_a", "GET", "/v1/sync/state");
      const bState = await env.call("tok_b", "GET", "/v1/sync/state");
      assert.deepEqual(aState.json?.profile, { secretMarker: "alice-only" });
      assert.equal(Array.isArray(aState.json.healthMarkers), true);
      assert.deepEqual(bState.json?.profile, { secretMarker: "bob-only" });
      assert.equal(bState.json.healthMarkers, undefined);

      // Entitlement stays scoped per user.
      const aMe = await env.call("tok_a", "GET", "/v1/me");
      const bMe = await env.call("tok_b", "GET", "/v1/me");
      assert.equal((aMe.json?.entitlement as { isPaid: boolean }).isPaid, true);
      assert.equal((bMe.json?.entitlement as { isPaid: boolean }).isPaid, false);

      // MCP inbox isolation: B cannot read or ack A's pending inbox item.
      const [item] = await env.db
        .insert(mcpInboxItems)
        .values({
          userId: "u_a",
          kind: "meal_log",
          idempotencyKey: "idor-key-1",
          payload: { name: "Dal" },
          sourceHost: "gemini",
        })
        .returning({ id: mcpInboxItems.id });

      const bInbox = await env.call("tok_b", "GET", "/v1/sync/inbox");
      assert.equal((bInbox.json?.items as unknown[]).length, 0);
      const bAck = await env.call("tok_b", "POST", "/v1/sync/inbox/ack", { ids: [item.id] });
      assert.equal(bAck.json?.acknowledged, 0);

      const aInbox = await env.call("tok_a", "GET", "/v1/sync/inbox");
      assert.equal((aInbox.json?.items as unknown[]).length, 1);

      // Session revocation only deletes caller's other sessions.
      const expiresAt = new Date(Date.now() + 86_400_000);
      await env.db.insert(sessionTable).values([
        { id: "s_a1", token: "tok_a", userId: "u_a", expiresAt },
        { id: "s_a2", token: "tok_a2", userId: "u_a", expiresAt },
        { id: "s_b1", token: "tok_b", userId: "u_b", expiresAt },
        { id: "s_b2", token: "tok_b2", userId: "u_b", expiresAt },
      ]);
      const revokeB = await env.call("tok_b", "POST", "/v1/auth/sessions/revoke-others");
      assert.equal(revokeB.json?.revokedCount, 1);
      const remainingA = await env.db.select().from(sessionTable).where(eq(sessionTable.userId, "u_a"));
      assert.equal(remainingA.length, 2);
    } finally {
      await env.close();
    }
  });

  test("isolates family management and account deletion across users", async () => {
    const env = await setupIdorEnv();
    try {
      const famA = await env.call("tok_a", "POST", "/v1/family", { name: "Alpha", displayName: "Alice" });
      const codeA = (famA.json?.family as { inviteCode: string }).inviteCode;
      await env.call("tok_b", "POST", "/v1/family/join", { code: codeA, displayName: "Bob" });
      await env.call("tok_c", "POST", "/v1/family", { name: "Gamma", displayName: "Cara" });

      // Member B cannot rotate invite code or kick Alice.
      assert.equal((await env.call("tok_b", "POST", "/v1/family/invite/rotate")).status, 403);
      assert.equal((await env.call("tok_b", "DELETE", "/v1/family/members/u_a")).status, 403);

      // Head C in a different family cannot kick Bob from Alpha or read Alpha's prep.
      await env.call("tok_a", "PUT", "/v1/family/me/prep", {
        meals: [{ day: "2026-12-25", mealType: "dinner", foods: [{ name: "Paneer", grams: 150 }] }],
      });
      await env.call("tok_c", "DELETE", "/v1/family/members/u_b");
      const alphaAfter = await env.call("tok_a", "GET", "/v1/family");
      assert.equal((alphaAfter.json?.family as { members: unknown[] }).members.length, 2);
      const prepC = await env.call("tok_c", "GET", "/v1/family/prep?day=2026-12-25");
      assert.equal((prepC.json?.meals as unknown[]).length, 0);

      // Deleting User B leaves User A's data untouched.
      const photoA = await env.photos.save(VALID_JPEG, "image/jpeg", "u_a");
      await env.call("tok_b", "DELETE", "/v1/me");
      assert.equal((await env.call("tok_a", "GET", "/v1/me")).status, 200);
      assert.equal((await env.call("tok_a", "GET", `/v1/photos/${photoA}`)).status, 200);
    } finally {
      await env.close();
    }
  });
});
