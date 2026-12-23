import assert from "node:assert/strict";
import { test } from "node:test";
import { openTestDb } from "./helpers";
import { createPhotoStore } from "../src/services/photos";

test("photo bytes round-trip through the database store", async () => {
  const { db, close } = await openTestDb();
  try {
    const store = createPhotoStore({ db });
    const bytes = new Uint8Array([0xff, 0xd8, 0x00, 0x01, 0x02]);
    const id = await store.save(bytes, "image/jpeg");

    const loaded = await store.load(id);
    assert.equal(loaded?.contentType, "image/jpeg");
    assert.deepEqual(new Uint8Array(loaded.bytes), bytes);

    assert.equal(await store.load("00000000-0000-0000-0000-000000000000"), null);
  } finally {
    await close();
  }
});

test("presigned S3 PUT URLs omit forced CRC32 checksum query params", async () => {
  const { db, close } = await openTestDb();
  try {
    const store = createPhotoStore({
      db,
      s3: {
        endpoint: "http://localhost:9000",
        region: "us-east-1",
        bucket: "ripe-photos",
        accessKeyId: "test-key",
        secretAccessKey: "test-secret",
        forcePathStyle: true,
      },
    });
    const { uploadUrl } = await store.createPresignedUpload("image/jpeg", 1024);
    const parsed = new URL(uploadUrl);
    assert.equal(parsed.searchParams.has("x-amz-checksum-crc32"), false);
    assert.equal(parsed.searchParams.has("x-amz-sdk-checksum-algorithm"), false);
  } finally {
    await close();
  }
});
