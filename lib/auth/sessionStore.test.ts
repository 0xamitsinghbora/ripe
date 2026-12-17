import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { StorageLike } from "../storage/migrations";
import {
  AUTH_SESSION_KEY,
  clearAuthSession,
  readAuthSession,
  writeAuthSession,
} from "./sessionStore";

function memoryStore(): StorageLike {
  const map = new Map<string, string | number | boolean>();
  return {
    getString: (k) => {
      const v = map.get(k);
      return typeof v === "string" ? v : undefined;
    },
    getNumber: (k) => {
      const v = map.get(k);
      return typeof v === "number" ? v : undefined;
    },
    set: (k, v) => map.set(k, v),
    delete: (k) => map.delete(k),
  };
}

describe("auth session store", () => {
  test("round-trips bearer session and clears cleanly", () => {
    const store = memoryStore();
    assert.equal(readAuthSession(store), null);

    writeAuthSession(store, {
      token: "tok_123",
      user: { id: "u_1", email: "user@example.com", name: "User", region: "IN" },
    });
    const loaded = readAuthSession(store);
    assert.ok(loaded);
    assert.equal(loaded.token, "tok_123");
    assert.equal(loaded.user.region, "IN");

    clearAuthSession(store);
    assert.equal(readAuthSession(store), null);
    assert.equal(store.getString(AUTH_SESSION_KEY), undefined);
  });
});
