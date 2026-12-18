import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { StorageLike } from "../storage/migrations";
import {
  AUTH_SESSION_KEY,
  AUTH_TOKEN_SECRET_KEY,
  clearAuthSession,
  createAsyncDeleteSecretStore,
  readAuthSession,
  setDefaultSecretStore,
  writeAuthSession,
  type SecretStoreLike,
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

function memorySecretStore(): SecretStoreLike & { raw: Map<string, string> } {
  const raw = new Map<string, string>();
  return {
    raw,
    getItem: (k) => raw.get(k) ?? null,
    setItem: (k, v) => {
      raw.set(k, v);
    },
    deleteItem: (k) => {
      raw.delete(k);
    },
  };
}

describe("auth session store", () => {
  test("round-trips bearer session in fallback store and clears cleanly", () => {
    setDefaultSecretStore(null);
    const store = memoryStore();
    assert.equal(readAuthSession(store, null), null);

    writeAuthSession(
      store,
      {
        token: "tok_123",
        user: { id: "u_1", email: "user@example.com", name: "User", region: "IN" },
      },
      null,
    );
    const loaded = readAuthSession(store, null);
    assert.ok(loaded);
    assert.equal(loaded.token, "tok_123");
    assert.equal(loaded.user.region, "IN");

    clearAuthSession(store, null);
    assert.equal(readAuthSession(store, null), null);
    assert.equal(store.getString(AUTH_SESSION_KEY), undefined);
  });

  test("stores token in SecretStore without keeping plaintext token in MMKV and migrates legacy records", () => {
    const store = memoryStore();
    const secret = memorySecretStore();

    writeAuthSession(
      store,
      {
        token: "secret_tok_abc",
        user: { id: "u_2", email: "sec@example.com", name: "Sec", region: "US" },
      },
      secret,
    );

    const mmkvRaw = store.getString(AUTH_SESSION_KEY) ?? "";
    assert.ok(!mmkvRaw.includes("secret_tok_abc"), "MMKV must not store plaintext token");
    assert.equal(secret.raw.get(AUTH_TOKEN_SECRET_KEY), "secret_tok_abc");

    // Reset memory cache and verify cold read from SecretStore.
    setDefaultSecretStore(secret);
    const loaded = readAuthSession(store, secret);
    assert.ok(loaded);
    assert.equal(loaded.token, "secret_tok_abc");
    assert.equal(loaded.user.email, "sec@example.com");

    // Legacy plaintext MMKV session gets migrated into SecretStore on read.
    const legacyStore = memoryStore();
    const legacySecret = memorySecretStore();
    legacyStore.set(
      AUTH_SESSION_KEY,
      JSON.stringify({
        token: "legacy_tok_999",
        user: { id: "u_3", email: "legacy@example.com", name: "Leg", region: "GB" },
      }),
    );
    setDefaultSecretStore(legacySecret);
    const migrated = readAuthSession(legacyStore, legacySecret);
    assert.equal(migrated?.token, "legacy_tok_999");
    assert.equal(legacySecret.raw.get(AUTH_TOKEN_SECRET_KEY), "legacy_tok_999");
    assert.ok(!(legacyStore.getString(AUTH_SESSION_KEY) ?? "").includes("legacy_tok_999"));

    clearAuthSession(legacyStore, legacySecret);
    assert.equal(legacySecret.raw.get(AUTH_TOKEN_SECRET_KEY), undefined);
    assert.equal(readAuthSession(legacyStore, legacySecret), null);
    setDefaultSecretStore(null);
  });

  test("createAsyncDeleteSecretStore prevents an in-flight deleteItemAsync from wiping a subsequent setItem", async () => {
    const raw = new Map<string, string>([[AUTH_TOKEN_SECRET_KEY, "old_tok"]]);
    let resolveDelete!: () => void;
    const store = createAsyncDeleteSecretStore({
      getItem: (k) => raw.get(k) ?? null,
      setItem: (k, v) => {
        raw.set(k, v);
      },
      deleteItemAsync: (k) =>
        new Promise<void>((resolve) => {
          resolveDelete = () => {
            raw.delete(k);
            resolve();
          };
        }),
    });

    store.deleteItem(AUTH_TOKEN_SECRET_KEY);
    store.setItem(AUTH_TOKEN_SECRET_KEY, "new_tok");
    assert.equal(store.getItem(AUTH_TOKEN_SECRET_KEY), "new_tok");

    // Simulate async native delete finishing AFTER the synchronous setItem.
    resolveDelete();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(store.getItem(AUTH_TOKEN_SECRET_KEY), "new_tok");
  });
});
