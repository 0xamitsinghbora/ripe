import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { describe, test } from "node:test";
import { sign } from "hono/jwt";
import { createIdTokenVerifier } from "../src/auth/idTokens";
import { sha256 } from "../src/auth/tokens";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
});
const publicJwk = {
  ...publicKey.export({ format: "jwk" }),
  kid: "k1",
  alg: "RS256",
  use: "sig",
};
const privateJwk = {
  ...privateKey.export({ format: "jwk" }),
  kid: "k1",
  alg: "RS256",
};

const verifier = createIdTokenVerifier({
  appleAudiences: ["com.ripe.app"],
  googleAudiences: ["web-client"],
  fetchJwks: () => Promise.resolve([publicJwk]),
});

function token(
  claims: Record<string, unknown>,
  key: Record<string, unknown> = privateJwk,
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  // The header kid comes from the JWK.
  return sign(
    { iat: now, exp: now + 600, ...claims },
    key as Parameters<typeof sign>[1],
    "RS256",
  );
}

describe("ID token verification", () => {
  test("a genuine Google token yields its subject and verified email", async () => {
    const idToken = await token({
      iss: "https://accounts.google.com",
      aud: "web-client",
      sub: "g-123",
      email: "Lee@Example.com",
      email_verified: true,
    });
    assert.deepEqual(await verifier("google", idToken, {}), {
      provider: "google",
      subject: "g-123",
      email: "lee@example.com",
      emailVerified: true,
    });
  });

  test("a token for another app is rejected", async () => {
    const idToken = await token({
      iss: "https://accounts.google.com",
      aud: "someone-else",
      sub: "g-1",
    });
    await assert.rejects(verifier("google", idToken, {}), {
      code: "invalid_token",
    });
  });

  test("an expired token is rejected", async () => {
    const past = Math.floor(Date.now() / 1000) - 3600;
    const idToken = await token({
      iss: "https://accounts.google.com",
      aud: "web-client",
      sub: "g-1",
      iat: past,
      exp: past + 60,
    });
    await assert.rejects(verifier("google", idToken, {}), {
      code: "invalid_token",
    });
  });

  test("Apple needs the raw nonce matching the token's hashed one", async () => {
    const idToken = await token({
      iss: "https://appleid.apple.com",
      aud: "com.ripe.app",
      sub: "a-1",
      nonce: sha256("raw-nonce"),
      email_verified: "true",
      email: "x@privaterelay.appleid.com",
    });
    const ok = await verifier("apple", idToken, { nonce: "raw-nonce" });
    assert.equal(ok.subject, "a-1");
    assert.equal(ok.emailVerified, true);
    await assert.rejects(verifier("apple", idToken, { nonce: "other" }), {
      code: "invalid_token",
    });
    await assert.rejects(verifier("apple", idToken, {}), {
      code: "invalid_token",
    });
  });

  test("a token signed by an unknown key is rejected", async () => {
    const { privateKey: otherKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
    });
    const forged = await token(
      { iss: "https://accounts.google.com", aud: "web-client", sub: "g-1" },
      { ...otherKey.export({ format: "jwk" }), kid: "k1", alg: "RS256" },
    );
    await assert.rejects(verifier("google", forged, {}), {
      code: "invalid_token",
    });
  });
});
