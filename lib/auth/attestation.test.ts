import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, test } from "node:test";
import {
  createAttestationToken,
  createHmacAttestationHeaderProvider,
  hmacSha256Hex,
} from "./attestation";

describe("client app attestation HMAC", () => {
  test("matches Node crypto HMAC-SHA256 for short and multi-block secrets/messages", () => {
    for (const secret of ["short-secret", "ripe-test-attest-secret-32chars!!", "x".repeat(90)]) {
      for (const msg of ["", "v1.1700000000000.nonce_1", "a".repeat(200)]) {
        const expected = createHmac("sha256", secret).update(msg).digest("hex");
        assert.equal(hmacSha256Hex(secret, msg), expected);
      }
    }
  });

  test("formats v1.<ts>.<nonce>.<hexSig> header tokens accepted by the server verifier", () => {
    const secret = "ripe-test-attest-secret-32chars!!";
    const token = createAttestationToken(secret, 1_750_000_000_000, "abc-123");
    const parts = token.split(".");
    assert.equal(parts.length, 4);
    assert.equal(parts[0], "v1");
    assert.equal(parts[1], "1750000000000");
    assert.equal(parts[2], "abc-123");
    assert.equal(
      parts[3],
      createHmac("sha256", secret).update("v1.1750000000000.abc-123").digest("hex"),
    );

    const provider = createHmacAttestationHeaderProvider(secret, () => "fixed");
    const headers = provider();
    assert.ok(headers["X-App-Attest"].startsWith("v1."));
    assert.ok(headers["X-App-Attest"].includes(".fixed."));
  });
});
