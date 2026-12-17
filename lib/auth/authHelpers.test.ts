import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { ApiRequestError } from "../api/errors";
import {
  buildOAuthStartUrl,
  formatAppleFullName,
  isAuthRequiredError,
  parseOAuthCallbackUrl,
} from "./authHelpers";

describe("auth helpers", () => {
  test("formats Apple full name cleanly", () => {
    assert.equal(formatAppleFullName(null), undefined);
    assert.equal(formatAppleFullName({ givenName: " ", familyName: null }), undefined);
    assert.equal(formatAppleFullName({ givenName: "Amit", familyName: "Bora" }), "Amit Bora");
    assert.equal(formatAppleFullName({ givenName: "Amit", familyName: null }), "Amit");
  });

  test("builds OAuth start URL and parses callback parameters", () => {
    const start = buildOAuthStartUrl({
      baseUrl: "https://api.ripe.app/",
      provider: "google",
      redirectUri: "ripe://auth/callback",
    });
    assert.equal(
      start,
      "https://api.ripe.app/v1/auth/oauth/start?provider=google&redirect_uri=ripe%3A%2F%2Fauth%2Fcallback",
    );

    assert.deepEqual(parseOAuthCallbackUrl("ripe://auth/callback?code=abc123"), { code: "abc123" });
    assert.deepEqual(parseOAuthCallbackUrl("ripe://auth/callback?error=access_denied"), {
      error: "access_denied",
    });
    assert.deepEqual(parseOAuthCallbackUrl("ripe://auth/callback"), {
      error: "Missing sign-in confirmation code",
    });
  });

  test("detects 401 unauthorized API errors", () => {
    assert.equal(isAuthRequiredError(new ApiRequestError("unauthorized", "Sign in required", 401)), true);
    assert.equal(isAuthRequiredError(new ApiRequestError("forbidden", "Pro required", 403)), false);
    assert.equal(isAuthRequiredError(new Error("boom")), false);
  });
});
