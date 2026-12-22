import { createHmac } from "node:crypto";
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createApp } from "../src/app";
import type { RipeAuth } from "../src/auth/auth";
import { createHmacAttestationVerifier } from "../src/auth/attestation";
import type { Db } from "../src/db/client";
import type { LookupCache } from "../src/services/cache";
import type { FoodService } from "../src/services/foods";
import type { PhotoStore } from "../src/services/photos";
import type { ValkeyClient } from "../src/services/valkey";

function signAttestToken(secret: string, ts: number, nonce: string): string {
  const sig = createHmac("sha256", secret).update(`v1.${ts}.${nonce}`).digest("hex");
  return `v1.${ts}.${nonce}.${sig}`;
}

function makeAttestedApp(secret: string, valkey?: ValkeyClient | null) {
  const db = new Proxy({ insert: () => ({ values: () => Promise.resolve() }) }, {}) as unknown as Db;
  const cache: LookupCache = {
    get: () => Promise.resolve(null),
    set: () => Promise.resolve(),
  };
  const auth = {
    api: { getSession: () => Promise.resolve(null) },
    handler: () => new Response("Not found", { status: 404 }),
  } as unknown as RipeAuth;
  return createApp({
    db,
    auth,
    valkey,
    ai: { json: () => Promise.reject(new Error("offline")) },
    foods: { resolveCatalogFood: () => null } as unknown as FoodService,
    photos: {} as PhotoStore,
    cache,
    attestationVerifier: createHmacAttestationVerifier(secret, { valkey }),
  });
}

describe("app attestation & security gating", () => {
  test("verifies signed X-App-Attest headers and blocks tampered, expired, or replayed requests", async () => {
    const secret = "ripe-test-attest-secret-32chars!!";
    const verifier = createHmacAttestationVerifier(secret);
    const now = Date.now();
    const valid = signAttestToken(secret, now, "nonce-123");
    const stale = signAttestToken(secret, now - 10 * 60 * 1000, "nonce-old");

    assert.equal(await verifier(new Headers({ "x-app-attest": valid }), "/v1/plans/meal"), true);
    assert.equal(
      await verifier(new Headers({ "x-app-attest": valid }), "/v1/plans/meal"),
      false,
      "replayed nonce should be rejected",
    );
    assert.equal(await verifier(new Headers({ "x-app-attest": stale }), "/v1/plans/meal"), false);
    assert.equal(await verifier(new Headers({ "x-app-attest": `${valid.slice(0, -2)}00` }), "/v1/plans/meal"), false);

    const app = makeAttestedApp(secret);
    const blocked = await app.request("/v1/plans/workout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ daysPerWeek: 3 }),
    });
    assert.equal(blocked.status, 403);

    const appValid = signAttestToken(secret, now, "nonce-app-1");
    const allowed = await app.request("/v1/plans/workout", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-App-Attest": appValid,
      },
      body: JSON.stringify({ daysPerWeek: 3 }),
    });
    assert.equal(allowed.status, 200);

    const replayed = await app.request("/v1/plans/workout", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-App-Attest": appValid,
      },
      body: JSON.stringify({ daysPerWeek: 3 }),
    });
    assert.equal(replayed.status, 403);

    for (const authPath of [
      "/api/auth/sign-in/email-otp",
      "/api/auth/link-social",
      "/api/auth/update-user",
      "/api/auth/sign-out",
    ]) {
      const blockedAuth = await app.request(authPath, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      assert.equal(blockedAuth.status, 403, `${authPath} should require attestation`);
    }
  });

  test("rejects replayed attestation nonces across distributed Valkey SET NX", async () => {
    const secret = "ripe-test-attest-secret-32chars!!";
    const seen = new Set<string>();
    const mockValkey = {
      set: (key: string) => {
        if (seen.has(key)) return Promise.resolve(null);
        seen.add(key);
        return Promise.resolve("OK");
      },
    } as unknown as ValkeyClient;

    const verifierA = createHmacAttestationVerifier(secret, { valkey: mockValkey });
    const verifierB = createHmacAttestationVerifier(secret, { valkey: mockValkey });
    const token = signAttestToken(secret, Date.now(), "shared-nonce-1");

    assert.equal(await verifierA(new Headers({ "x-app-attest": token }), "/v1/me"), true);
    assert.equal(
      await verifierB(new Headers({ "x-app-attest": token }), "/v1/me"),
      false,
      "second worker with shared Valkey must reject replayed nonce",
    );
  });
});
