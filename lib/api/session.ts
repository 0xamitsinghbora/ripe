import * as SecureStore from "expo-secure-store";
import type { AccountInfo, AuthResponse, AuthTokens } from "@/shared/api";
import { storage } from "../storage/mmkv";
import { apiConfig } from "./config";
import { ApiRequestError, parseError } from "./errors";
import { timeoutSignal } from "./timeout";
import { identifyAccount } from "../analytics/events";

/**
 * The signed-in account on this device.
 *
 * Tokens live in the secure store; the non-secret account summary is mirrored
 * into MMKV (`account`) so screens can render it reactively. Every install
 * gets a guest account on first contact with the server, so the rest of the
 * app can assume a session whenever it is online.
 */

const TOKENS_KEY = "ripe.session.tokens";
export const ACCOUNT_KEY = "account";
/** Refresh this long before the access token actually expires. */
const REFRESH_MARGIN_MS = 60_000;

let tokens: AuthTokens | null = null;
let loaded = false;
let pending: Promise<AuthTokens> | null = null;

async function load(): Promise<void> {
  if (loaded) return;
  const raw = await SecureStore.getItemAsync(TOKENS_KEY);
  tokens = raw ? (JSON.parse(raw) as AuthTokens) : null;
  loaded = true;
}

/** Stores a fresh session (after guest creation, refresh, or sign-in). */
export async function setSession(response: AuthResponse): Promise<void> {
  tokens = response.tokens;
  loaded = true;
  await SecureStore.setItemAsync(TOKENS_KEY, JSON.stringify(response.tokens));
  storage.set(ACCOUNT_KEY, JSON.stringify(response.account));
  identifyAccount(response.account);
}

/** Forgets the session locally. The next request creates a new guest. */
export async function clearSession(): Promise<void> {
  tokens = null;
  loaded = true;
  await SecureStore.deleteItemAsync(TOKENS_KEY);
  storage.delete(ACCOUNT_KEY);
}

export function getAccount(): AccountInfo | null {
  const raw = storage.getString(ACCOUNT_KEY);
  return raw ? (JSON.parse(raw) as AccountInfo) : null;
}

export async function getRefreshToken(): Promise<string | null> {
  await load();
  return tokens?.refreshToken ?? null;
}

/** The current access token without network, for image headers. May be stale. */
export function peekAccessToken(): string | null {
  return tokens?.accessToken ?? null;
}

/**
 * A valid access token: the stored one, a refreshed one, or a new guest's.
 * Concurrent callers share one in-flight request.
 */
export async function getAccessToken(): Promise<string> {
  await load();
  if (tokens && tokens.accessTokenExpiresAt - REFRESH_MARGIN_MS > Date.now()) {
    return tokens.accessToken;
  }
  pending ??= (tokens ? refresh(tokens.refreshToken) : createGuest()).finally(() => {
    pending = null;
  });
  return (await pending).accessToken;
}

/** Called after a 401: the token was revoked or expired early. */
export async function invalidateAccessToken(): Promise<void> {
  await load();
  if (tokens) tokens = { ...tokens, accessTokenExpiresAt: 0 };
}

async function createGuest(): Promise<AuthTokens> {
  const response = await authFetch("/v1/auth/guest", {});
  await setSession(response);
  return response.tokens;
}

async function refresh(refreshToken: string): Promise<AuthTokens> {
  try {
    const response = await authFetch("/v1/auth/refresh", { refreshToken });
    await setSession(response);
    return response.tokens;
  } catch (error) {
    // Revoked or expired for good: start over as a guest. Local data stays and
    // is pushed to the new account by the sync engine (see lib/sync/engine.ts).
    if (error instanceof ApiRequestError && error.code === "unauthorized") {
      await clearSession();
      sessionLostListeners.forEach((listener) => { listener(); });
      return createGuest();
    }
    throw error;
  }
}

const sessionLostListeners = new Set<() => void>();

/** Notifies when the server rejected the session and a new guest replaced it. */
export function onSessionLost(listener: () => void): () => void {
  sessionLostListeners.add(listener);
  return () => sessionLostListeners.delete(listener);
}

async function authFetch(path: string, body: unknown): Promise<AuthResponse> {
  let response: Response;
  const timeout = timeoutSignal(apiConfig.timeoutMs);
  try {
    response = await fetch(`${apiConfig.baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: timeout.signal,
    });
  } catch (error) {
    throw new ApiRequestError(
      timeout.timedOut() ? "timeout" : "offline",
      error instanceof Error ? error.message : "Network error"
    );
  } finally {
    timeout.clear();
  }
  if (!response.ok) throw await parseError(response);
  return (await response.json()) as AuthResponse;
}
