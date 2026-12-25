import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { eq } from "drizzle-orm";
import { MCP_SCOPES } from "../../shared/mcp";
import { createApp } from "../src/app";
import { createAuth } from "../src/auth/auth";
import { mcpOauthClients, mcpOauthTokens, user as userTable } from "../src/db/schema";
import loadFoodStore from "../src/food/fdc/loadStore";
import { loadIndiaStore } from "../src/food/india/indiaStore";
import { computePkceS256, verifyMcpAccessToken } from "../src/mcp/oauth";
import { createLookupCache } from "../src/services/cache";
import { createFoodService } from "../src/services/foods";
import { createPhotoStore } from "../src/services/photos";
import { fakeAi, openTestDb } from "./helpers";

const foodDb = loadFoodStore(path.join(import.meta.dirname, "..", "data", "food"));
const indiaDb = loadIndiaStore(path.join(import.meta.dirname, "..", "data", "food"));

async function makeOauthHarness() {
  const { db, close } = await openTestDb();
  const { store } = await foodDb;
  const india = await indiaDb;
  const photoDir = await mkdtemp(path.join(tmpdir(), "ripe-oauth-photos-"));
  const ai = fakeAi();
  const cache = createLookupCache(db);
  const otpByEmail = new Map<string, string>();
  const auth = createAuth({
    db,
    secret: "ripe-test-secret-for-unit-tests-only-32bytes",
    baseURL: "https://api.ripe.app",
    onLocalOtp: (email, otp) => {
      otpByEmail.set(email, otp);
    },
  });
  const app = createApp({
    db,
    ai,
    auth,
    authRequired: true,
    foods: createFoodService({ store, india, ai, cache }),
    cache,
    photos: createPhotoStore({ db, directory: photoDir }),
    mcp: {
      enabled: true,
      accessMode: "freemium_funnel",
      publicBaseUrl: "https://api.ripe.app",
      allowedReturnOrigins: ["https://ripe.app", "https://chatgpt.com"],
      allowLocalhost: false,
    },
  });

  await db.insert(mcpOauthClients).values({
    clientId: "chatgpt-prod",
    name: "ChatGPT",
    redirectUris: ["https://chatgpt.com/aip/callback"],
    allowedScopes: [...MCP_SCOPES],
  });

  async function signInUser(email: string): Promise<{ userId: string; bearer: string }> {
    await app.request("/api/auth/email-otp/send-verification-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, type: "sign-in" }),
    });
    const otp = otpByEmail.get(email) ?? "";
    const res = await app.request("/api/auth/sign-in/email-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, otp }),
    });
    const json = (await res.json()) as { token: string; user: { id: string } };
    return { userId: json.user.id, bearer: json.token };
  }

  return { app, db, close, signInUser };
}

describe("MCP OAuth 2.1 + PKCE", () => {
  it("serves RFC 9728 and RFC 8414 discovery metadata", async () => {
    const h = await makeOauthHarness();
    try {
      const pr = await h.app.request("/.well-known/oauth-protected-resource");
      assert.equal(pr.status, 200);
      const prJson = (await pr.json()) as { resource: string; scopes_supported: string[] };
      assert.equal(prJson.resource, "https://api.ripe.app/mcp");
      assert.ok(prJson.scopes_supported.includes("nutrition:read"));

      const asRes = await h.app.request("/.well-known/oauth-authorization-server");
      assert.equal(asRes.status, 200);
      const asJson = (await asRes.json()) as { code_challenge_methods_supported: string[] };
      assert.deepEqual(asJson.code_challenge_methods_supported, ["S256"]);
    } finally {
      await h.close();
    }
  });

  it("enforces PKCE S256, exact redirect_uri, Origin, and CSRF protection on /oauth/authorize", async () => {
    const h = await makeOauthHarness();
    try {
      const { userId, bearer } = await h.signInUser("oauth-test@example.com");
      const verifier = "v".repeat(50);
      const challenge = computePkceS256(verifier);

      // Invalid redirect URI rejected.
      const badRedirect = await h.app.request(
        `/oauth/authorize?response_type=code&client_id=chatgpt-prod&redirect_uri=${encodeURIComponent("https://evil.example/cb")}&code_challenge=${challenge}&code_challenge_method=S256`,
        { headers: { Authorization: `Bearer ${bearer}` } },
      );
      assert.equal(badRedirect.status, 400);

      // Missing S256 rejected.
      const badPkce = await h.app.request(
        `/oauth/authorize?response_type=code&client_id=chatgpt-prod&redirect_uri=${encodeURIComponent("https://chatgpt.com/aip/callback")}&code_challenge=abc&code_challenge_method=plain`,
        { headers: { Authorization: `Bearer ${bearer}` } },
      );
      assert.equal(badPkce.status, 400);

      // Valid GET returns consent HTML + CSRF cookie.
      const getConsent = await h.app.request(
        `/oauth/authorize?response_type=code&client_id=chatgpt-prod&redirect_uri=${encodeURIComponent("https://chatgpt.com/aip/callback")}&code_challenge=${challenge}&code_challenge_method=S256&state=xyz&scope=nutrition:read+billing:checkout`,
        { headers: { Authorization: `Bearer ${bearer}` } },
      );
      assert.equal(getConsent.status, 200);
      const html = await getConsent.text();
      const setCookie = getConsent.headers.get("set-cookie") ?? "";
      const csrfMatch = /name="csrf_token" value="([^"]+)"/.exec(html);
      const cookieMatch = /(ripe_mcp_csrf=[^;]+)/.exec(setCookie);
      assert.ok(csrfMatch?.[1] && cookieMatch?.[1]);

      // Wrong Origin on POST rejected with 403.
      const badOrigin = await h.app.request("/oauth/authorize", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${bearer}`,
          Origin: "https://evil.example",
          Cookie: cookieMatch[1],
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          csrf_token: csrfMatch[1],
          client_id: "chatgpt-prod",
          redirect_uri: "https://chatgpt.com/aip/callback",
          state: "xyz",
          code_challenge: challenge,
          code_challenge_method: "S256",
          scope: "nutrition:read billing:checkout",
          decision: "allow",
        }),
      });
      assert.equal(badOrigin.status, 403);

      // Wrong CSRF token rejected with 403.
      const badCsrf = await h.app.request("/oauth/authorize", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${bearer}`,
          Origin: "https://api.ripe.app",
          Cookie: cookieMatch[1],
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          csrf_token: "wrong-csrf",
          client_id: "chatgpt-prod",
          redirect_uri: "https://chatgpt.com/aip/callback",
          state: "xyz",
          code_challenge: challenge,
          code_challenge_method: "S256",
          scope: "nutrition:read billing:checkout",
          decision: "allow",
        }),
      });
      assert.equal(badCsrf.status, 403);

      // Valid POST issues single-use authorization code.
      const approve = await h.app.request("/oauth/authorize", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${bearer}`,
          Origin: "https://api.ripe.app",
          Cookie: cookieMatch[1],
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          csrf_token: csrfMatch[1],
          client_id: "chatgpt-prod",
          redirect_uri: "https://chatgpt.com/aip/callback",
          state: "xyz",
          code_challenge: challenge,
          code_challenge_method: "S256",
          scope: "nutrition:read billing:checkout",
          decision: "allow",
        }),
      });
      assert.equal(approve.status, 302);
      const location = new URL(approve.headers.get("location") ?? "");
      const code = location.searchParams.get("code") ?? "";
      assert.ok(code.startsWith("ripe_ac_"));
      assert.equal(location.searchParams.get("state"), "xyz");

      // Exchange succeeds with matching PKCE verifier.
      const exchange = await h.app.request("/oauth/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grant_type: "authorization_code",
          code,
          code_verifier: verifier,
          redirect_uri: "https://chatgpt.com/aip/callback",
          client_id: "chatgpt-prod",
        }),
      });
      assert.equal(exchange.status, 200);
      const tokens = (await exchange.json()) as { access_token: string; refresh_token: string; scope: string };
      assert.ok(tokens.access_token.startsWith("ripe_at_"));
      assert.equal(tokens.scope, "nutrition:read billing:checkout");

      // Code reuse fails (single-use).
      const replay = await h.app.request("/oauth/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grant_type: "authorization_code",
          code,
          code_verifier: verifier,
          redirect_uri: "https://chatgpt.com/aip/callback",
          client_id: "chatgpt-prod",
        }),
      });
      assert.equal(replay.status, 400);

      // Refresh rotation mints new tokens and invalidates the old ones.
      const refresh = await h.app.request("/oauth/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grant_type: "refresh_token",
          refresh_token: tokens.refresh_token,
          client_id: "chatgpt-prod",
        }),
      });
      assert.equal(refresh.status, 200);
      const rotated = (await refresh.json()) as { access_token: string; refresh_token: string };
      assert.notEqual(rotated.access_token, tokens.access_token);
      assert.equal(await verifyMcpAccessToken({ db: h.db, rawToken: tokens.access_token }), null);
      assert.ok(await verifyMcpAccessToken({ db: h.db, rawToken: rotated.access_token }));

      // Account deletion cascades and revokes MCP tokens immediately.
      const del = await h.app.request("/v1/me", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${bearer}` },
      });
      assert.equal(del.status, 200);
      const remainingTokens = await h.db
        .select()
        .from(mcpOauthTokens)
        .where(eq(mcpOauthTokens.userId, userId));
      assert.equal(remainingTokens.length, 0);
      const remainingUsers = await h.db.select().from(userTable).where(eq(userTable.id, userId));
      assert.equal(remainingUsers.length, 0);
    } finally {
      await h.close();
    }
  });

  it("revokes tokens via /oauth/revoke and POST /v1/auth/sessions/revoke-others", async () => {
    const h = await makeOauthHarness();
    try {
      const { userId, bearer } = await h.signInUser("revoke-test@example.com");
      const { issueTokenPair } = await import("../src/mcp/oauth");
      const pair1 = await issueTokenPair({
        db: h.db,
        userId,
        clientId: "chatgpt-prod",
        scopes: [...MCP_SCOPES],
      });
      const pair2 = await issueTokenPair({
        db: h.db,
        userId,
        clientId: "chatgpt-prod",
        scopes: [...MCP_SCOPES],
      });

      // Explicit /oauth/revoke invalidates pair1 only.
      const rev = await h.app.request("/oauth/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: pair1.accessToken }),
      });
      assert.equal(rev.status, 200);
      assert.equal(await verifyMcpAccessToken({ db: h.db, rawToken: pair1.accessToken }), null);
      assert.ok(await verifyMcpAccessToken({ db: h.db, rawToken: pair2.accessToken }));

      // revoke-others invalidates remaining MCP tokens for that user.
      const revOthers = await h.app.request("/v1/auth/sessions/revoke-others", {
        method: "POST",
        headers: { Authorization: `Bearer ${bearer}` },
      });
      assert.equal(revOthers.status, 200);
      assert.equal(await verifyMcpAccessToken({ db: h.db, rawToken: pair2.accessToken }), null);
    } finally {
      await h.close();
    }
  });
});
