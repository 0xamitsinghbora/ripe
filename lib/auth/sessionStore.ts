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
