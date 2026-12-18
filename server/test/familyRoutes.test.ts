import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { Hono } from "hono";
import type { RipeAuth } from "../src/auth/auth";
import type { DbHandle } from "../src/db/client";
import { user } from "../src/db/schema";
import { errorHandler } from "../src/http";
import { registerFamilyRoutes } from "../src/routes/family";
import { openTestDb } from "./helpers";

/** Bearer <userId> signs in as that user. */
const auth = {
  api: {
    getSession: ({ headers }: { headers: Headers }) => {
      const id = headers.get("authorization")?.replace("Bearer ", "");
      if (!id) return Promise.resolve(null);
      return Promise.resolve({
        session: { token: id },
        user: { id, email: `${id}@example.com`, name: id, region: "IN", createdAt: new Date() },
      });
    },
  },
} as unknown as RipeAuth;

describe("family routes", () => {
  let handle: DbHandle;
  let app: Hono;

  before(async () => {
    handle = await openTestDb();
    await handle.db.insert(user).values([
      { id: "asha", name: "Asha", email: "asha@example.com" },
      { id: "ravi", name: "Ravi", email: "ravi@example.com" },
    ]);
    app = new Hono();
    app.onError(errorHandler);
    registerFamilyRoutes(app, { auth, db: handle.db });
  });
  after(async () => {
    await handle.close();
  });

  const call = async (as: string | null, method: string, url: string, body?: unknown) => {
    const headers: Record<string, string> = as ? { Authorization: `Bearer ${as}` } : {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const res = await app.request(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    return { status: res.status, json: text ? JSON.parse(text) : null };
  };

  test("needs a signed-in user", async () => {
    assert.equal((await call(null, "GET", "/v1/family")).status, 401);
  });

  test("create, join, share status with the head only, cook for everyone, leave", async () => {
    assert.deepEqual((await call("asha", "GET", "/v1/family")).json, { family: null });

    const created = await call("asha", "POST", "/v1/family", { name: "Home", displayName: "Asha" });
    assert.equal(created.status, 200);
    const code: string = created.json.family.inviteCode;
    assert.equal(code.length, 8);

    assert.equal((await call("ravi", "POST", "/v1/family/join", { code: "WRONG123", displayName: "Ravi" })).status, 404);
    const joined = await call("ravi", "POST", "/v1/family/join", { code: code.toLowerCase(), displayName: "Ravi" });
    assert.equal(joined.status, 200);
    assert.equal(joined.json.family.inviteCode, undefined);
    assert.equal((await call("ravi", "POST", "/v1/family", { name: "Other", displayName: "Ravi" })).status, 400);

    const status = { day: "2025-03-10", mealsLogged: 2, caloriesPct: 80, proteinPct: 70, workoutDone: true, streakDays: 4 };
    assert.equal((await call("ravi", "PUT", "/v1/family/me/status", { status })).status, 204);
    const headView = await call("asha", "GET", "/v1/family");
    assert.deepEqual(headView.json.family.members.find((m: { userId: string }) => m.userId === "ravi").status, status);

    await call("ravi", "PATCH", "/v1/family/me", { shareStatus: false, isCook: true });
    const hidden = await call("asha", "GET", "/v1/family");
    assert.equal(hidden.json.family.members.find((m: { userId: string }) => m.userId === "ravi").status, undefined);

    await call("asha", "PUT", "/v1/family/me/prep", {
      meals: [{ day: "2025-03-10", mealType: "dinner", foods: [{ name: "Toor Dal", grams: 150 }] }],
    });
    await call("ravi", "PUT", "/v1/family/me/prep", {
      meals: [{ day: "2025-03-10", mealType: "dinner", foods: [{ name: "Toor Dal", grams: 220 }] }],
    });
    const prep = await call("ravi", "GET", "/v1/family/prep?day=2025-03-10");
    assert.deepEqual(prep.json.meals[0].dishes[0], {
      name: "Toor Dal",
      totalGrams: 370,
      portions: [{ name: "Ravi", grams: 220 }, { name: "Asha", grams: 150 }],
    });

    assert.equal((await call("ravi", "POST", "/v1/family/invite/rotate")).status, 403);
    await call("asha", "POST", "/v1/family/leave");
    const after = await call("ravi", "GET", "/v1/family");
    assert.equal(after.json.family.members.length, 1);
    assert.equal(after.json.family.members[0].role, "head");
    await call("ravi", "POST", "/v1/family/leave");
    assert.deepEqual((await call("ravi", "GET", "/v1/family")).json, { family: null });
  });
});
