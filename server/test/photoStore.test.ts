import assert from "node:assert/strict";
import { test } from "node:test";
import { openDb } from "../src/db/client";
import { createPhotoStore } from "../src/services/photos";

test("photo bytes round-trip through the database store", async () => {
  const { db, close } = await openDb({ pgliteDir: "memory://" });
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
