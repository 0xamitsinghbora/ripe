import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { Hono } from "hono";
import { createHmacAttestationVerifier } from "../src/auth/attestation";
import { createApp } from "../src/app";
import { createAuth } from "../src/auth/auth";
import { loadEnv } from "../src/env";
import loadFoodStore from "../src/food/fdc/loadStore";
import { loadIndiaStore } from "../src/food/india/indiaStore";
import { registerUpdatesRoutes } from "../src/routes/updatesRoutes";
import { createLookupCache } from "../src/services/cache";
import { createFoodService } from "../src/services/foods";
import { createPhotoStore } from "../src/services/photos";
import { createOtaAssetStore, sha256Hex } from "../src/updates/assetStore";
import { buildMultipartMixedResponse, sha256HexToBase64Url } from "../src/updates/manifest";
import { createOtaUpdateService } from "../src/updates/service";
import { createOtaSigner, verifyOtaSignature } from "../src/updates/signing";
import { fakeAi, openTestDb } from "./helpers";

const PUBLISH_TOKEN = "test-ota-publish-token-at-least-32-chars";

function generateTestKeypairDir(): Promise<{ dir: string; certPem: string; keyPem: string }> {
  return (async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "ripe-ota-cert-"));
    const script = path.resolve(import.meta.dirname, "../../scripts/ota/keygen.ts");
    execFileSync(process.execPath, [
      "--import",
      "tsx",
      script,
      "--out-dir",
      dir,
      "--force",
    ], { cwd: path.resolve(import.meta.dirname, ".."), stdio: "pipe" });
    const certPem = await readFile(path.join(dir, "ota-certificate.pem"), "utf8");
    const keyPem = await readFile(path.join(dir, "ota-private.pem"), "utf8");
    return { dir, certPem, keyPem };
  })();
}

function parseSingleMultipart(contentType: string, body: string): {
  name: string;
  signatureHeader: string;
  payload: string;
} {
  const boundaryMatch = /boundary=([^;\s]+)/.exec(contentType);
  assert.ok(boundaryMatch, `Expected multipart boundary in ${contentType}`);
  const boundary = boundaryMatch[1];
  const parts = body.split(`--${boundary}`);
  assert.ok(parts.length >= 3, "Expected at least one multipart section");
  const part = parts[1].replace(/^\r\n/, "").replace(/\r\n$/, "");
  const splitIdx = part.indexOf("\r\n\r\n");
  assert.ok(splitIdx !== -1, "Expected CRLF header/body separator");
  const headerLines = part.slice(0, splitIdx).split("\r\n");
  const payload = part.slice(splitIdx + 4);

  const disp = headerLines.find((l) => l.toLowerCase().startsWith("content-disposition:")) ?? "";
  const nameMatch = /name="([^"]+)"/.exec(disp);
  assert.ok(nameMatch, `Missing part name in ${disp}`);
  const sigLine = headerLines.find((l) => l.toLowerCase().startsWith("expo-signature:")) ?? "";
  const signatureHeader = sigLine.replace(/^expo-signature:\s*/i, "");
  assert.ok(signatureHeader, "Missing expo-signature header");
  return { name: nameMatch[1], signatureHeader, payload };
}

function extractSigBase64(signatureHeader: string): string {
  const match = /\bsig="([^"]+)"/.exec(signatureHeader);
  assert.ok(match, `Invalid expo-signature header: ${signatureHeader}`);
  return match[1];
}

describe("OTA signing & env guardrails", () => {
  it("generates a valid self-signed RSA cert and verifies signatures (rejecting tampers)", async () => {
    const { dir, certPem, keyPem } = await generateTestKeypairDir();
    try {
      const signer = createOtaSigner({ privateKeyPem: keyPem, keyid: "main" });
      const payload = Buffer.from('{"id":"abc","runtimeVersion":"1.0.0"}', "utf8");
      const sigB64 = signer.signBytes(payload);
      assert.equal(
        verifyOtaSignature({ certificatePem: certPem, payload, signatureBase64: sigB64 }),
        true,
      );

      // 1-byte tamper must fail verification.
      const tampered = Buffer.from('{"id":"abd","runtimeVersion":"1.0.0"}', "utf8");
      assert.equal(
        verifyOtaSignature({ certificatePem: certPem, payload: tampered, signatureBase64: sigB64 }),
        false,
      );

      assert.deepEqual(signer.validateExpectHeader('sig, keyid="main", alg="rsa-v1_5-sha256"'), {
        ok: true,
      });
      assert.equal(
        signer.validateExpectHeader('sig, keyid="other", alg="rsa-v1_5-sha256"').ok,
        false,
      );
      assert.equal(
        signer.validateExpectHeader('sig, keyid="main", alg="ecdsa-p256"').ok,
        false,
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("rejects non-RSA signing keys", () => {
    const { privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    assert.throws(() => createOtaSigner({ privateKeyPem: pem }), /must be RSA/);
  });

  it("formats multipart/mixed with exact CRLF bytes", () => {
    const payload = Buffer.from('{"hello":"world"}', "utf8");
    const { contentType, body } = buildMultipartMixedResponse({
      partName: "manifest",
      bodyBytes: payload,
      signatureHeader: 'sig="AAAA", keyid="main", alg="rsa-v1_5-sha256"',
      boundary: "test-boundary",
    });
    assert.equal(contentType, "multipart/mixed; boundary=test-boundary");
    const parsed = parseSingleMultipart(contentType, body.toString("utf8"));
    assert.equal(parsed.name, "manifest");
    assert.equal(parsed.payload, '{"hello":"world"}');
  });

  it("fails closed in loadEnv when OTA_ENABLED=true misses key or dedicated S3 bucket", () => {
    assert.throws(
      () =>
        loadEnv({
          NODE_ENV: "test",
          OTA_ENABLED: "true",
        }),
      /OTA_SIGNING_PRIVATE_KEY/,
    );
    assert.throws(
      () =>
        loadEnv({
          NODE_ENV: "test",
          OTA_ENABLED: "true",
          OTA_SIGNING_PRIVATE_KEY: "dummy",
          PHOTO_STORAGE: "s3",
          S3_BUCKET: "ripe-photos",
          S3_ACCESS_KEY_ID: "key",
          S3_SECRET_ACCESS_KEY: "secret",
        }),
      /S3_OTA_BUCKET/,
    );
  });
});

describe("OTA HTTP routes & Postgres integration", () => {
  it("supports publish -> dedupe -> signed manifest -> noUpdateAvailable -> asset serving -> auth bypass checks", async () => {
    const { dir: certDir, certPem, keyPem } = await generateTestKeypairDir();
    const otaDir = await mkdtemp(path.join(tmpdir(), "ripe-ota-assets-"));
    const photoDir = await mkdtemp(path.join(tmpdir(), "ripe-ota-photos-"));
    const { db, close } = await openTestDb();

    try {
      const signer = createOtaSigner({ privateKeyPem: keyPem, keyid: "main" });
      const assetStore = createOtaAssetStore({ db, directory: otaDir });
      const ota = createOtaUpdateService({
        db,
        assetStore,
        signer,
        publishToken: PUBLISH_TOKEN,
      });

      const store = await loadFoodStore(path.join(import.meta.dirname, "..", "data", "food"));
      const india = await loadIndiaStore(path.join(import.meta.dirname, "..", "data", "food"));
      const cache = createLookupCache(db);
      const auth = createAuth({
        db,
        secret: "ripe-test-secret-for-unit-tests-only-32bytes",
        baseURL: "http://localhost:8000",
      });

      // Enable BOTH authRequired AND attestationVerifier to verify /updates/* works outside /v1/*
      const app = createApp({
        db,
        ai: fakeAi(),
        auth,
        authRequired: true,
        attestationVerifier: createHmacAttestationVerifier("test-attest-secret-32-bytes-long"),
        foods: createFoodService({ store: store.store, india, ai: fakeAi(), cache }),
        cache,
        photos: createPhotoStore({ db, directory: photoDir }),
        ota,
      });

      // 1. Admin rejects missing/wrong token
      const unauth = await app.request("/updates/admin/updates");
      assert.equal(unauth.status, 401);
      const wrong = await app.request("/updates/admin/updates", {
        headers: { Authorization: "Bearer wrong-token-value" },
      });
      assert.equal(wrong.status, 401);

      // 2. When no update exists, manifest endpoint returns signed noUpdateAvailable directive
      const initialRes = await app.request("/updates/manifest", {
        headers: {
          "expo-protocol-version": "1",
          "expo-platform": "android",
          "expo-runtime-version": "fp-111",
          "expo-channel-name": "preview",
          "expo-expect-signature": 'sig, keyid="main", alg="rsa-v1_5-sha256"',
        },
      });
      assert.equal(initialRes.status, 200);
      assert.equal(initialRes.headers.get("expo-protocol-version"), "1");
      const initialPart = parseSingleMultipart(
        initialRes.headers.get("content-type") ?? "",
        await initialRes.text(),
      );
      assert.equal(initialPart.name, "directive");
      assert.deepEqual(JSON.parse(initialPart.payload), { type: "noUpdateAvailable" });
      assert.equal(
        verifyOtaSignature({
          certificatePem: certPem,
          payload: Buffer.from(initialPart.payload, "utf8"),
          signatureBase64: extractSigBase64(initialPart.signatureHeader),
        }),
        true,
      );

      // 3. Asset check & SHA-256 mismatch rejection
      const bundleBytes = Buffer.from("console.log('bundle v1');", "utf8");
      const bundleHash = sha256Hex(bundleBytes);
      const iconBytes = Buffer.from("fake-png-bytes", "utf8");
      const iconHash = sha256Hex(iconBytes);

      const checkRes = await app.request("/updates/admin/assets/check", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${PUBLISH_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ platform: "android", sha256s: [bundleHash, iconHash] }),
      });
      assert.equal(checkRes.status, 200);
      assert.deepEqual(await checkRes.json(), { missing: [bundleHash, iconHash] });

      const mismatchRes = await app.request(`/updates/admin/assets/android/${bundleHash}`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${PUBLISH_TOKEN}`, "Content-Type": "application/javascript" },
        body: Buffer.from("tampered", "utf8"),
      });
      assert.equal(mismatchRes.status, 400);

      // 4. Rejects publishing update before assets exist
      const missingAssetPub = await app.request("/updates/admin/updates", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${PUBLISH_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          channel: "preview",
          platform: "android",
          runtimeVersion: "fp-111",
          launchAsset: { sha256: bundleHash, contentType: "application/javascript", fileExtension: ".hbc" },
          assets: [{ sha256: iconHash, contentType: "image/png", fileExtension: ".png" }],
        }),
      });
      assert.equal(missingAssetPub.status, 400);

      // 5. Upload assets & verify idempotent deduplication
      const upBundle = await app.request(`/updates/admin/assets/android/${bundleHash}`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${PUBLISH_TOKEN}`,
          "Content-Type": "application/javascript",
          "x-ota-file-extension": ".hbc",
        },
        body: bundleBytes,
      });
      assert.equal(upBundle.status, 201);
      assert.deepEqual(await upBundle.json(), { sha256: bundleHash, alreadyExisted: false });

      const upBundleAgain = await app.request(`/updates/admin/assets/android/${bundleHash}`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${PUBLISH_TOKEN}`, "Content-Type": "application/javascript" },
        body: bundleBytes,
      });
      assert.equal(upBundleAgain.status, 200);
      assert.deepEqual(await upBundleAgain.json(), { sha256: bundleHash, alreadyExisted: true });

      const upIcon = await app.request(`/updates/admin/assets/android/${iconHash}`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${PUBLISH_TOKEN}`,
          "Content-Type": "image/png",
          "x-ota-file-extension": ".png",
        },
        body: iconBytes,
      });
      assert.equal(upIcon.status, 201);

      // 6. Publish v1 update
      const pubV1 = await app.request("/updates/admin/updates", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${PUBLISH_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          channel: "preview",
          platform: "android",
          runtimeVersion: "fp-111",
          launchAsset: { sha256: bundleHash, contentType: "application/javascript", fileExtension: ".hbc" },
          assets: [{ sha256: iconHash, contentType: "image/png", fileExtension: ".png" }],
          message: "v1 release",
          gitCommit: "abc1234",
        }),
      });
      assert.equal(pubV1.status, 201);
      const v1 = (await pubV1.json()) as { id: string; isActive: boolean };
      assert.equal(v1.isActive, true);

      // 7. Fetch signed manifest
      const manifestRes = await app.request("http://localhost:8000/updates/manifest", {
        headers: {
          "expo-protocol-version": "1",
          "expo-platform": "android",
          "expo-runtime-version": "fp-111",
          "expo-channel-name": "preview",
          "expo-expect-signature": 'sig, keyid="main", alg="rsa-v1_5-sha256"',
        },
      });
      assert.equal(manifestRes.status, 200);
      const mPart = parseSingleMultipart(
        manifestRes.headers.get("content-type") ?? "",
        await manifestRes.text(),
      );
      assert.equal(mPart.name, "manifest");
      assert.equal(
        verifyOtaSignature({
          certificatePem: certPem,
          payload: Buffer.from(mPart.payload, "utf8"),
          signatureBase64: extractSigBase64(mPart.signatureHeader),
        }),
        true,
      );
      const manifest = JSON.parse(mPart.payload);
      assert.equal(manifest.id, v1.id);
      assert.equal(manifest.runtimeVersion, "fp-111");
      assert.equal(manifest.launchAsset.hash, sha256HexToBase64Url(bundleHash));
      assert.equal(
        manifest.launchAsset.url,
        `http://localhost:8000/updates/assets/android/${bundleHash}`,
      );
      assert.equal(manifest.extra.channel, "preview");
      assert.equal(manifest.extra.message, "v1 release");

      // 8. Download asset & check immutable cache header
      const assetRes = await app.request(`/updates/assets/android/${bundleHash}`);
      assert.equal(assetRes.status, 200);
      assert.equal(assetRes.headers.get("cache-control"), "public, max-age=31536000, immutable");
      assert.deepEqual(Buffer.from(await assetRes.arrayBuffer()), bundleBytes);

      const badAsset = await app.request("/updates/assets/android/not-a-hash");
      assert.equal(badAsset.status, 400);

      // 9. Already on v1 -> returns signed noUpdateAvailable
      const sameRes = await app.request("/updates/manifest", {
        headers: {
          "expo-protocol-version": "1",
          "expo-platform": "android",
          "expo-runtime-version": "fp-111",
          "expo-channel-name": "preview",
          "expo-current-update-id": v1.id,
        },
      });
      const samePart = parseSingleMultipart(
        sameRes.headers.get("content-type") ?? "",
        await sameRes.text(),
      );
      assert.equal(samePart.name, "directive");

      // 10. Different runtimeVersion or channel -> noUpdateAvailable
      const wrongFpRes = await app.request("/updates/manifest", {
        headers: {
          "expo-protocol-version": "1",
          "expo-platform": "android",
          "expo-runtime-version": "fp-999",
          "expo-channel-name": "preview",
        },
      });
      assert.equal(
        parseSingleMultipart(wrongFpRes.headers.get("content-type") ?? "", await wrongFpRes.text()).name,
        "directive",
      );

      // 11. Unknown keyid rejected with 406
      const badKey = await app.request("/updates/manifest", {
        headers: {
          "expo-protocol-version": "1",
          "expo-platform": "android",
          "expo-runtime-version": "fp-111",
          "expo-channel-name": "preview",
          "expo-expect-signature": 'sig, keyid="wrong", alg="rsa-v1_5-sha256"',
        },
      });
      assert.equal(badKey.status, 406);

      // 12. Publish v2 on same tuple atomically flips active pointer
      const bundleV2 = Buffer.from("console.log('bundle v2');", "utf8");
      const bundleV2Hash = sha256Hex(bundleV2);
      await app.request(`/updates/admin/assets/android/${bundleV2Hash}`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${PUBLISH_TOKEN}`, "Content-Type": "application/javascript" },
        body: bundleV2,
      });
      const pubV2 = await app.request("/updates/admin/updates", {
        method: "POST",
        headers: { Authorization: `Bearer ${PUBLISH_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: "preview",
          platform: "android",
          runtimeVersion: "fp-111",
          launchAsset: { sha256: bundleV2Hash, contentType: "application/javascript", fileExtension: ".hbc" },
          assets: [{ sha256: iconHash, contentType: "image/png", fileExtension: ".png" }],
          message: "v2 release",
        }),
      });
      assert.equal(pubV2.status, 201);
      const v2 = (await pubV2.json()) as { id: string };

      const listRes = await app.request("/updates/admin/updates?channel=preview&platform=android", {
        headers: { Authorization: `Bearer ${PUBLISH_TOKEN}` },
      });
      assert.equal(listRes.status, 200);
      const { updates } = (await listRes.json()) as { updates: { id: string; isActive: boolean }[] };
      assert.equal(updates.length, 2);
      assert.equal(updates.find((u) => u.id === v2.id)?.isActive, true);
      assert.equal(updates.find((u) => u.id === v1.id)?.isActive, false);

      // 13. Fails closed (503) when OTA_PUBLISH_TOKEN is unset
      const disabledApp = new Hono();
      registerUpdatesRoutes(disabledApp, {
        ota: createOtaUpdateService({ db, assetStore, signer }),
        requestIp: () => "127.0.0.1",
      });
      const disabledRes = await disabledApp.request("/updates/admin/updates");
      assert.equal(disabledRes.status, 503);

      // 14. Public asset CDN base URL override rewrites manifest URLs
      const cdnApp = new Hono();
      registerUpdatesRoutes(cdnApp, {
        ota: createOtaUpdateService({
          db,
          assetStore,
          signer,
          publishToken: PUBLISH_TOKEN,
          publicAssetBaseUrl: "https://ota-cdn.ripe.example/",
        }),
        requestIp: () => "127.0.0.1",
      });
      const cdnRes = await cdnApp.request("/updates/manifest", {
        headers: {
          "expo-protocol-version": "1",
          "expo-platform": "android",
          "expo-runtime-version": "fp-111",
          "expo-channel-name": "preview",
        },
      });
      const cdnPart = parseSingleMultipart(cdnRes.headers.get("content-type") ?? "", await cdnRes.text());
      const cdnManifest = JSON.parse(cdnPart.payload);
      assert.equal(
        cdnManifest.launchAsset.url,
        `https://ota-cdn.ripe.example/assets/android/${bundleV2Hash}`,
      );
    } finally {
      await close();
      await rm(certDir, { recursive: true, force: true });
      await rm(otaDir, { recursive: true, force: true });
      await rm(photoDir, { recursive: true, force: true });
    }
  });
});
