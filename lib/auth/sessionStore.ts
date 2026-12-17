import type { StorageLike } from "../storage/migrations";

export const AUTH_SESSION_KEY = "auth_session";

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

export function readAuthSession(store: StorageLike): StoredAuthSession | null {
  const raw = store.getString(AUTH_SESSION_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredAuthSession> | null;
    if (typeof parsed?.token === "string" && parsed.token && parsed.user?.id && parsed.user.email) {
      return parsed as StoredAuthSession;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeAuthSession(store: StorageLike, session: StoredAuthSession): void {
  store.set(AUTH_SESSION_KEY, JSON.stringify(session));
}

export function clearAuthSession(store: StorageLike): void {
  store.delete(AUTH_SESSION_KEY);
}
