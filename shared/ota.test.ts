import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatExpoSignatureHeader,
  isOtaChannel,
  isOtaPlatform,
  isValidRuntimeVersion,
  isValidSha256Hex,
  normalizeFileExtension,
  otaAssetStorageKey,
  parseExpectSignatureHeader,
} from "./ota";

describe("shared/ota", () => {
  it("validates channels and platforms", () => {
    assert.equal(isOtaChannel("development"), true);
    assert.equal(isOtaChannel("preview"), true);
    assert.equal(isOtaChannel("production"), true);
    assert.equal(isOtaChannel("staging"), false);
    assert.equal(isOtaPlatform("android"), true);
    assert.equal(isOtaPlatform("ios"), true);
    assert.equal(isOtaPlatform("web"), false);
  });

  it("validates SHA-256 hex digests and runtime versions", () => {
    assert.equal(isValidSha256Hex("a".repeat(64)), true);
    assert.equal(isValidSha256Hex("A".repeat(64)), false);
    assert.equal(isValidSha256Hex("a".repeat(63)), false);
    assert.equal(isValidSha256Hex("../etc/passwd"), false);

    assert.equal(isValidRuntimeVersion("1.2.1"), true);
    assert.equal(isValidRuntimeVersion("9a8b7c6d5e4f3a2b1c0d"), true);
    assert.equal(isValidRuntimeVersion("dev_runtime-1.0"), true);
    assert.equal(isValidRuntimeVersion(""), false);
    assert.equal(isValidRuntimeVersion("a/b"), false);
  });

  it("normalizes safe file extensions", () => {
    assert.equal(normalizeFileExtension("hbc"), ".hbc");
    assert.equal(normalizeFileExtension(".PNG"), ".png");
    assert.equal(normalizeFileExtension(""), "");
    assert.equal(normalizeFileExtension("../exe"), "");
  });

  it("formats and parses Expo code-signing headers", () => {
    const header = formatExpoSignatureHeader({
      signatureBase64: "YWJjZA==",
      keyid: "main",
    });
    assert.equal(header, 'sig="YWJjZA==", keyid="main", alg="rsa-v1_5-sha256"');

    const parsed = parseExpectSignatureHeader('sig, keyid="main", alg="rsa-v1_5-sha256"');
    assert.deepEqual(parsed, {
      expectsSignature: true,
      keyid: "main",
      alg: "rsa-v1_5-sha256",
    });

    assert.deepEqual(parseExpectSignatureHeader(undefined), { expectsSignature: false });
  });

  it("builds stable content-addressed storage keys", () => {
    const hash = "0".repeat(64);
    assert.equal(otaAssetStorageKey("android", hash), `assets/android/${hash}`);
  });
});
