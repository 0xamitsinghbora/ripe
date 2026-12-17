import { createHmac } from "node:crypto";
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createApp } from "../src/app";
import { createHmacAttestationVerifier } from "../src/auth/attestation";
import type { Db } from "../src/db/client";
import type { LookupCache } from "../src/services/cache";
import type { FoodService } from "../src/services/foods";
import type { PhotoStore } from "../src/services/photos";

function signAttestToken(secret: string, ts: number, nonce: string): string {
  const sig = createHmac("sha256", secret).update(`v1.${ts}.${nonce}`).digest("hex");
  return `v1.${ts}.${nonce}.${sig}`;
}

function makeAttestedApp(secret: string) {
  const db = new Proxy({ insert: () => ({ values: () => Promise.resolve() }) }, {}) as unknown as Db;
  const cache: LookupCache = {
    get: () => Promise.resolve(null),
    set: () => Promise.resolve(),
  };
  return createApp({
    db,
    ai: { json: () => Promise.reject(new Error("offline")) },
    foods: { resolveCatalogFood: () => null } as unknown as FoodService,
    photos: {} as PhotoStore,
    cache,
    attestationVerifier: createHmacAttestationVerifier(secret),
  });
}

describe("app attestation & security gating", () => {
  test("verifies signed X-App-Attest headers and blocks tampered or expired requests", async () => {
    const secret = "ripe-test-attest-secret-32chars!!";
    const verifier = createHmacAttestationVerifier(secret);
    const now = Date.now();
    const valid = signAttestToken(secret, now, "nonce-123");
    const stale = signAttestToken(secret, now - 10 * 60 * 1000, "nonce-old");

    assert.equal(await verifier(new Headers({ "x-app-attest": valid }), "/v1/plans/meal"), true);
    assert.equal(await verifier(new Headers({ "x-app-attest": stale }), "/v1/plans/meal"), false);
    assert.equal(await verifier(new Headers({ "x-app-attest": `${valid.slice(0, -2)}00` }), "/v1/plans/meal"), false);

    const app = makeAttestedApp(secret);
    const blocked = await app.request("/v1/plans/workout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ daysPerWeek: 3 }),
    });
    assert.equal(blocked.status, 403);

    const allowed = await app.request("/v1/plans/workout", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-App-Attest": valid,
      },
      body: JSON.stringify({ daysPerWeek: 3 }),
    });
    assert.equal(allowed.status, 200);
  });
});
