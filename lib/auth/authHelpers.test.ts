import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { ApiRequestError } from "../api/errors";
import {
  buildOAuthStartUrl,
  createOAuthExchangeCoalescer,
  firstQueryParam,
  formatAppleFullName,
  isAuthRequiredError,
  normalizeOtpInput,
  parseOAuthCallbackUrl,
  resolveNativeGoogleSignInConfig,
  resolvePersistedSessionUser,
  resolveSessionUpdates,
  shouldFallbackNativeGoogleError,
} from "./authHelpers";

describe("auth helpers", () => {
  test("formats Apple full name cleanly", () => {
    assert.equal(formatAppleFullName(null), undefined);
    assert.equal(formatAppleFullName({ givenName: " ", familyName: null }), undefined);
    assert.equal(formatAppleFullName({ givenName: "Amit", familyName: "Bora" }), "Amit Bora");
    assert.equal(formatAppleFullName({ givenName: "Amit", familyName: null }), "Amit");
  });

  test("builds OAuth start URL (including link ticket) and parses callback parameters", () => {
    const start = buildOAuthStartUrl({
      baseUrl: "https://api.ripe.app/",
      provider: "google",
      redirectUri: "ripe://auth/callback",
    });
    assert.equal(
      start,
      "https://api.ripe.app/v1/auth/oauth/start?provider=google&redirect_uri=ripe%3A%2F%2Fauth%2Fcallback",
    );

    const linked = buildOAuthStartUrl({
      baseUrl: "https://api.ripe.app",
      provider: "apple",
      redirectUri: "ripe://auth/callback",
      linkTicket: "tkt_123",
    });
    assert.ok(linked.includes("link_ticket=tkt_123"));

    assert.deepEqual(parseOAuthCallbackUrl("ripe://auth/callback?code=abc123"), { code: "abc123" });
    assert.deepEqual(parseOAuthCallbackUrl("ripe://auth/callback?linked=1"), { linked: true });
    assert.deepEqual(parseOAuthCallbackUrl("ripe://auth/callback?error=access_denied"), {
      error: "access_denied",
    });
    assert.deepEqual(parseOAuthCallbackUrl("ripe://auth/callback"), {
      error: "Missing sign-in confirmation code",
    });
  });

  test("preserves existing server region when requestedRegion is unset during restore", () => {
    const restoredUs = resolveSessionUpdates({
      existingEmail: "us@example.com",
      existingName: "Alex",
      existingRegion: "US",
      requestedRegion: undefined,
    });
    assert.deepEqual(restoredUs.updates, {});
    assert.equal(restoredUs.nextRegion, "US");

    const explicitSwitch = resolveSessionUpdates({
      existingEmail: "us@example.com",
      existingName: "Alex",
      existingRegion: "US",
      requestedRegion: "gb",
      displayName: "Alex K",
    });
    assert.deepEqual(explicitSwitch.updates, { region: "GB", name: "Alex K" });
    assert.equal(explicitSwitch.nextRegion, "GB");
  });

  test("detects 401 unauthorized API errors", () => {
    assert.equal(isAuthRequiredError(new ApiRequestError("unauthorized", "Sign in required", 401)), true);
    assert.equal(isAuthRequiredError(new ApiRequestError("forbidden", "Pro required", 403)), false);
    assert.equal(isAuthRequiredError(new Error("boom")), false);
  });

  test("only persists updated name/region when server update succeeds", () => {
    assert.deepEqual(
      resolvePersistedSessionUser({
        existingEmail: "sam@example.com",
        existingName: "Sam",
        existingRegion: "US",
        nextName: "Sammy",
        nextRegion: "GB",
        updateSucceeded: false,
      }),
      { name: "Sam", region: "US" },
    );

    assert.deepEqual(
      resolvePersistedSessionUser({
        existingEmail: "sam@example.com",
        existingName: "Sam",
        existingRegion: "US",
        nextName: "Sammy",
        nextRegion: "GB",
        updateSucceeded: true,
      }),
      { name: "Sammy", region: "GB" },
    );
  });

  test("coalesces concurrent and back-to-back OAuth code exchanges until TTL expires", async () => {
    const exchangeOnce = createOAuthExchangeCoalescer<{ token: string }>(5_000);
    let calls = 0;
    const fetcher = async (code: string) => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 10));
      return { token: `tok_${code}_${calls}` };
    };

    const [a, b] = await Promise.all([
      exchangeOnce("code_abc", fetcher, 1_000),
      exchangeOnce(" code_abc ", fetcher, 1_000),
    ]);
    assert.equal(calls, 1);
    assert.deepEqual(a, { token: "tok_code_abc_1" });
    assert.deepEqual(b, { token: "tok_code_abc_1" });

    const c = await exchangeOnce("code_abc", fetcher, 2_000);
    assert.equal(calls, 1);
    assert.deepEqual(c, { token: "tok_code_abc_1" });

    const afterExpiry = await exchangeOnce("code_abc", fetcher, Date.now() + 10_000);
    assert.equal(calls, 2);
    assert.deepEqual(afterExpiry, { token: "tok_code_abc_2" });
  });

  test("resolves native Google Sign-In config safely per platform", () => {
    assert.equal(resolveNativeGoogleSignInConfig({ platform: "web", webClientId: "web-id" }), null);
    assert.equal(resolveNativeGoogleSignInConfig({ platform: "android", webClientId: " " }), null);
    assert.deepEqual(
      resolveNativeGoogleSignInConfig({ platform: "android", webClientId: " web-id " }),
      { webClientId: "web-id" },
    );
    // iOS must skip native Google Sign-In when iosUrlScheme is unset so browser OAuth fallback runs.
    assert.equal(
      resolveNativeGoogleSignInConfig({ platform: "ios", webClientId: "web-id" }),
      null,
    );
    assert.deepEqual(
      resolveNativeGoogleSignInConfig({
        platform: "ios",
        webClientId: "web-id",
        iosClientId: "ios-id",
        iosUrlScheme: "com.googleusercontent.apps.123",
      }),
      { webClientId: "web-id", iosClientId: "ios-id" },
    );
  });

  test("classifies unconfigured or missing Play Services Google errors for browser fallback", () => {
    assert.equal(shouldFallbackNativeGoogleError(new Error("RNGoogleSignin is null")), true);
    assert.equal(shouldFallbackNativeGoogleError(new Error("Missing GoogleService-Info.plist")), true);
    assert.equal(
      shouldFallbackNativeGoogleError({ code: "PLAY_SERVICES_NOT_AVAILABLE" }, "PLAY_SERVICES_NOT_AVAILABLE"),
      true,
    );
    assert.equal(shouldFallbackNativeGoogleError(new Error("Network error")), false);
  });

  test("normalizes OTP and callback query parameters", () => {
    assert.equal(normalizeOtpInput("123 456"), "123456");
    assert.equal(normalizeOtpInput("ab12-34 5678"), "123456");
    assert.equal(firstQueryParam([" abc ", "def"]), "abc");
    assert.equal(firstQueryParam("  "), undefined);
  });
});
