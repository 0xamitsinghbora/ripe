import type { StorageLike } from "../storage/migrations";

export const AUTH_SESSION_KEY = "auth_session";
export const AUTH_TOKEN_SECRET_KEY = "ripe.auth_token";

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  region: string;
};

export type StoredAuthSession = {
  token: string;
  user: AuthUser;
};

export type SecretStoreLike = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  deleteItem: (key: string) => void;
};

export type AsyncDeleteSecretBackend = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  deleteItemAsync: (key: string) => Promise<void>;
};

/**
 * Wraps backends whose delete API is asynchronous (`expo-secure-store`) so an
 * in-flight `deleteItemAsync` never overwrites a subsequent synchronous `setItem`.
 */
export function createAsyncDeleteSecretStore(
  backend: AsyncDeleteSecretBackend,
): SecretStoreLike {
  const epochs = new Map<string, number>();
  const pendingDeletes = new Map<string, Promise<void>>();
  const desiredValues = new Map<string, string>();

  return {
    getItem: (key: string): string | null => {
      try {
        return backend.getItem(key);
      } catch {
        return null;
      }
    },
    setItem: (key: string, value: string): void => {
      const nextEpoch = (epochs.get(key) ?? 0) + 1;
      epochs.set(key, nextEpoch);
      desiredValues.set(key, value);
      backend.setItem(key, value);
      if (!pendingDeletes.has(key)) {
        desiredValues.delete(key);
      }
    },
    deleteItem: (key: string): void => {
      const nextEpoch = (epochs.get(key) ?? 0) + 1;
      epochs.set(key, nextEpoch);
      desiredValues.delete(key);
      const deletePromise = backend
        .deleteItemAsync(key)
        .catch(() => undefined)
        .finally(() => {
          if (pendingDeletes.get(key) === deletePromise) {
            pendingDeletes.delete(key);
          }
          const latest = desiredValues.get(key);
          if (latest !== undefined && epochs.get(key) !== nextEpoch) {
            try {
              backend.setItem(key, latest);
            } catch {
              // Non-fatal; cachedToken/MMKV state already reflects the latest session.
            }
          }
          if (epochs.get(key) === nextEpoch) {
            desiredValues.delete(key);
          }
        });
      pendingDeletes.set(key, deletePromise);
    },
  };
}

type PersistedAuthRecord = {
  user?: AuthUser;
  token?: string;
  tokenInSecureStore?: boolean;
};

let defaultSecretStore: SecretStoreLike | null = null;
let cachedToken: string | null = null;

export function setDefaultSecretStore(secretStore: SecretStoreLike | null): void {
  defaultSecretStore = secretStore;
  cachedToken = null;
}

export function readAuthSession(
  store: StorageLike,
  secretStore: SecretStoreLike | null = defaultSecretStore,
): StoredAuthSession | null {
  const raw = store.getString(AUTH_SESSION_KEY);
  if (!raw) {
    cachedToken = null;
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as PersistedAuthRecord | null;
    const user = parsed?.user;
    if (!user?.id || !user.email) return null;

    if (typeof parsed?.token === "string" && parsed.token) {
      // Migrate legacy plaintext MMKV token into SecureStore when available.
      if (secretStore) {
        try {
          secretStore.setItem(AUTH_TOKEN_SECRET_KEY, parsed.token);
          store.set(AUTH_SESSION_KEY, JSON.stringify({ user, tokenInSecureStore: true }));
        } catch {
          // Keep MMKV fallback if SecureStore write fails.
        }
      }
      cachedToken = parsed.token;
      return { token: parsed.token, user };
    }

    if (parsed?.tokenInSecureStore) {
      const token = cachedToken ?? secretStore?.getItem(AUTH_TOKEN_SECRET_KEY) ?? null;
      if (!token) return null;
      cachedToken = token;
      return { token, user };
    }

    return null;
  } catch {
    return null;
  }
}

export function writeAuthSession(
  store: StorageLike,
  session: StoredAuthSession,
  secretStore: SecretStoreLike | null = defaultSecretStore,
): void {
  cachedToken = session.token;
  if (secretStore) {
    try {
      secretStore.setItem(AUTH_TOKEN_SECRET_KEY, session.token);
      store.set(
        AUTH_SESSION_KEY,
        JSON.stringify({ user: session.user, tokenInSecureStore: true }),
      );
      return;
    } catch {
      // Fall back to MMKV when SecureStore is unavailable in runtime environment.
    }
  }
  store.set(AUTH_SESSION_KEY, JSON.stringify(session));
}

export function clearAuthSession(
  store: StorageLike,
  secretStore: SecretStoreLike | null = defaultSecretStore,
): void {
  cachedToken = null;
  if (secretStore) {
    try {
      secretStore.deleteItem(AUTH_TOKEN_SECRET_KEY);
    } catch {
      // Ignore secure store delete failures on sign-out.
    }
  }
  store.delete(AUTH_SESSION_KEY);
}
