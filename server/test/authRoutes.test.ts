import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createApp } from "../src/app";
import { sendOtpEmail, type RipeAuth } from "../src/auth/auth";
import { createHmacAttestationVerifier } from "../src/auth/attestation";
import type { Db } from "../src/db/client";
import type { LookupCache } from "../src/services/cache";
import type { FoodService } from "../src/services/foods";
import { purgeExpiredAuthRows } from "../src/services/maintenance";
import type { PhotoStore } from "../src/services/photos";
import type { ValkeyClient } from "../src/services/valkey";

function makeMockAuthRoutesApp(options: {
  linkedAccountExists: boolean;
  revokedIds?: { id: string }[];
  attestSecret?: string;
  valkey?: ValkeyClient | null;
}) {
  const db = {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: () => Promise.resolve(options.linkedAccountExists ? [{ id: "acc_1" }] : []),
        }),
      }),
    }),
    delete: () => ({
      where: () => ({
        returning: () => Promise.resolve(options.revokedIds ?? [{ id: "sess_old" }]),
      }),
    }),
    update: () => ({
      set: () => ({
        where: () => ({
          returning: () => Promise.resolve([]),
        }),
      }),
    }),
  } as unknown as Db;

  const auth = {
    handler: () => Promise.resolve(new Response("ok")),
    api: {
      getSession: ({ headers }: { headers: Headers }) => {
        const authz = headers.get("authorization");
        if (authz !== "Bearer tok_current") return Promise.resolve(null);
        return Promise.resolve({
          session: { token: "tok_current" },
          user: {
            id: "u_1",
            email: "user@example.com",
            name: "User",
            region: "US",
            createdAt: new Date(),
          },
        });
      },
      linkSocialAccount: ({ body }: { body: { callbackURL: string } }) =>
        Promise.resolve(
          new Response(null, {
            status: 302,
            headers: { location: `https://accounts.google.com/o/oauth2/v2/auth?cb=${encodeURIComponent(body.callbackURL)}` },
          }),
        ),
    },
  } as unknown as RipeAuth;

  const cache: LookupCache = {
    get: () => Promise.resolve(null),
    set: () => Promise.resolve(),
  };

  return createApp({
    db,
    valkey: options.valkey,
    ai: { json: () => Promise.reject(new Error("offline")) },
    auth,
    authProviders: { googleOAuth: true, appleOAuth: false },
    corsOrigins: ["https://app.ripe.example"],
    attestationVerifier: options.attestSecret
      ? createHmacAttestationVerifier(options.attestSecret)
      : undefined,
    foods: { resolveCatalogFood: () => null } as unknown as FoodService,
    photos: {} as PhotoStore,
    cache,
  });
}

describe("auth routes security & session management", () => {
  test("verifies OAuth link completion against pending state and account row", async () => {
    const appWithoutAccount = makeMockAuthRoutesApp({ linkedAccountExists: false });
    const missingPending = await appWithoutAccount.request(
      "/v1/auth/oauth/complete?mode=link&redirect_uri=ripe%3A%2F%2Fauth%2Fcallback",
    );
    assert.equal(missingPending.status, 302);
    assert.equal(
      missingPending.headers.get("location"),
      "ripe://auth/callback?error=Could%20not%20confirm%20account%20link",
    );

    const ticketRes = await appWithoutAccount.request("/v1/auth/oauth/link-ticket", {
      method: "POST",
      headers: { Authorization: "Bearer tok_current", "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "google" }),
    });
    assert.equal(ticketRes.status, 200);
    const { ticket } = (await ticketRes.json()) as { ticket: string };

    const startRes = await appWithoutAccount.request(
      `/v1/auth/oauth/start?provider=google&link_ticket=${encodeURIComponent(ticket)}&redirect_uri=ripe%3A%2F%2Fauth%2Fcallback`,
    );
    assert.equal(startRes.status, 302);
    const startLoc = new URL(startRes.headers.get("location") ?? "");
    const cbUrl = new URL(`http://localhost${startLoc.searchParams.get("cb") ?? ""}`);
    const pending = cbUrl.searchParams.get("pending") ?? "";
    assert.ok(pending);

    const unlinkedComplete = await appWithoutAccount.request(
      `/v1/auth/oauth/complete?mode=link&pending=${encodeURIComponent(pending)}&redirect_uri=ripe%3A%2F%2Fauth%2Fcallback`,
    );
    assert.equal(unlinkedComplete.status, 302);
    assert.equal(
      unlinkedComplete.headers.get("location"),
      "ripe://auth/callback?error=Account%20link%20was%20not%20completed",
    );

    const appWithAccount = makeMockAuthRoutesApp({ linkedAccountExists: true });
    const ticketRes2 = await appWithAccount.request("/v1/auth/oauth/link-ticket", {
      method: "POST",
      headers: { Authorization: "Bearer tok_current", "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "google" }),
    });
    const { ticket: ticket2 } = (await ticketRes2.json()) as { ticket: string };
    const startRes2 = await appWithAccount.request(
      `/v1/auth/oauth/start?provider=google&link_ticket=${encodeURIComponent(ticket2)}&redirect_uri=ripe%3A%2F%2Fauth%2Fcallback`,
    );
    const startLoc2 = new URL(startRes2.headers.get("location") ?? "");
    const cbUrl2 = new URL(`http://localhost${startLoc2.searchParams.get("cb") ?? ""}`);
    const pending2 = cbUrl2.searchParams.get("pending") ?? "";

    const linkedComplete = await appWithAccount.request(
      `/v1/auth/oauth/complete?mode=link&pending=${encodeURIComponent(pending2)}&redirect_uri=ripe%3A%2F%2Fauth%2Fcallback`,
    );
    assert.equal(linkedComplete.status, 302);
    assert.equal(linkedComplete.headers.get("location"), "ripe://auth/callback?linked=1");
  });

  test("revokes other active sessions when authenticated", async () => {
    const app = makeMockAuthRoutesApp({
      linkedAccountExists: true,
      revokedIds: [{ id: "s1" }, { id: "s2" }],
    });

    const unauth = await app.request("/v1/auth/sessions/revoke-others", { method: "POST" });
    assert.equal(unauth.status, 401);

    const ok = await app.request("/v1/auth/sessions/revoke-others", {
      method: "POST",
      headers: { Authorization: "Bearer tok_current" },
    });
    assert.equal(ok.status, 200);
    assert.deepEqual(await ok.json(), { revokedCount: 2 });
  });

  test("handles CORS preflight for Expo Web and configured origins even with attestation enabled", async () => {
    const app = makeMockAuthRoutesApp({
      linkedAccountExists: true,
      attestSecret: "ripe-test-attest-secret-32chars!!",
    });

    const preflight = await app.request("/api/auth/sign-in/email-otp", {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:8081",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "Content-Type, Authorization, X-App-Attest",
      },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), "http://localhost:8081");

    const customOrigin = await app.request("/v1/auth/providers", {
      method: "GET",
      headers: { Origin: "https://app.ripe.example" },
    });
    assert.equal(customOrigin.status, 403);
    assert.equal(customOrigin.headers.get("access-control-allow-origin"), "https://app.ripe.example");
  });

  test("purgeExpiredAuthRows deletes expired sessions and verification tokens", async () => {
    let deleteCalls = 0;
    const mockDb = {
      delete: () => ({
        where: () => ({
          returning: () => {
            deleteCalls += 1;
            return Promise.resolve(deleteCalls === 1 ? [{ id: "s1" }, { id: "s2" }] : [{ id: "v1" }]);
          },
        }),
      }),
    } as unknown as Db;

    const purged = await purgeExpiredAuthRows(mockDb, 1_750_000_000_000);
    assert.equal(deleteCalls, 2);
    assert.equal(purged, 3);
  });

  test("sendOtpEmail fails closed in production when RESEND_API_KEY is unset", async () => {
    await assert.rejects(
      () =>
        sendOtpEmail(
          { allowLocalOtpFallback: false },
          { email: "prod@example.com", otp: "123456", type: "sign-in" },
        ),
      /RESEND_API_KEY/,
    );

    let capturedOtp = "";
    await sendOtpEmail(
      {
        allowLocalOtpFallback: false,
        onLocalOtp: (_email, otp) => {
          capturedOtp = otp;
        },
      },
      { email: "test@example.com", otp: "654321", type: "sign-in" },
    );
    assert.equal(capturedOtp, "654321");
  });

  test("allows OAuth redirect_uri for configured web origins while rejecting untrusted origins", async () => {
    const app = makeMockAuthRoutesApp({ linkedAccountExists: false });
    const allowedErr = await app.request(
      "/v1/auth/oauth/complete?error=access_denied&redirect_uri=https%3A%2F%2Fapp.ripe.example%2Fauth%2Fcallback",
    );
    assert.equal(allowedErr.status, 302);
    assert.equal(
      allowedErr.headers.get("location"),
      "https://app.ripe.example/auth/callback?error=access_denied",
    );

    const blockedErr = await app.request(
      "/v1/auth/oauth/complete?error=access_denied&redirect_uri=https%3A%2F%2Fevil.example%2Fauth%2Fcallback",
    );
    assert.equal(blockedErr.status, 302);
    assert.equal(
      blockedErr.headers.get("location"),
      "ripe://auth/callback?error=access_denied",
    );
  });

  test("consumes Valkey OAuth link tickets atomically so concurrent starts cannot reuse a ticket", async () => {
    const kv = new Map<string, string>();
    const mockValkey = {
      set: (key: string, val: string) => {
        kv.set(key, val);
        return Promise.resolve("OK");
      },
      multi: () => {
        const ops: (() => unknown)[] = [];
        const chain = {
          get: (key: string) => {
            ops.push(() => kv.get(key) ?? null);
            return chain;
          },
          del: (key: string) => {
            ops.push(() => (kv.delete(key) ? 1 : 0));
            return chain;
          },
          exec: () => Promise.resolve(ops.map((fn) => [null, fn()] as [null, unknown])),
        };
        return chain;
      },
    } as unknown as ValkeyClient;

    const app = makeMockAuthRoutesApp({ linkedAccountExists: true, valkey: mockValkey });
    const ticketRes = await app.request("/v1/auth/oauth/link-ticket", {
      method: "POST",
      headers: { Authorization: "Bearer tok_current", "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "google" }),
    });
    assert.equal(ticketRes.status, 200);
    const { ticket } = (await ticketRes.json()) as { ticket: string };

    const [first, second] = await Promise.all([
      app.request(`/v1/auth/oauth/start?provider=google&link_ticket=${encodeURIComponent(ticket)}&redirect_uri=ripe%3A%2F%2Fauth%2Fcallback`),
      app.request(`/v1/auth/oauth/start?provider=google&link_ticket=${encodeURIComponent(ticket)}&redirect_uri=ripe%3A%2F%2Fauth%2Fcallback`),
    ]);
    const locations = [first.headers.get("location") ?? "", second.headers.get("location") ?? ""];
    assert.equal(locations.filter((l) => l.startsWith("https://accounts.google.com/")).length, 1);
    assert.equal(
      locations.filter((l) => l.includes("error=Invalid%20or%20expired%20account%20link%20ticket")).length,
      1,
    );
  });
});
