import assert from "node:assert/strict";
import { test } from "node:test";
import { openDb } from "../src/db/client";
import { users } from "../src/db/schema";
import { createPhotoStore } from "../src/services/photos";

test("photo bytes round-trip through the database store", async () => {
  const { db, close } = await openDb({ pgliteDir: "memory://" });
  try {
    const [user] = await db.insert(users).values({}).returning({ id: users.id });
    const store = createPhotoStore({ db });
    const bytes = new Uint8Array([0xff, 0xd8, 0x00, 0x01, 0x02]);
    const id = await store.save(user!.id, bytes, "image/jpeg");

    const loaded = await store.load(user!.id, id);
    assert.equal(loaded?.contentType, "image/jpeg");
    assert.deepEqual(new Uint8Array(loaded!.bytes), bytes);

    const [other] = await db.insert(users).values({}).returning({ id: users.id });
    assert.equal(await store.load(other!.id, id), null);

    await store.removeAll(user!.id);
    assert.equal(await store.load(user!.id, id), null);
  } finally {
    await close();
  }
});
