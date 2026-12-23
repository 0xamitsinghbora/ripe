import * as AppleAuthentication from "expo-apple-authentication";
import Constants from "expo-constants";
import * as Crypto from "expo-crypto";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import type { AuthProvidersResponse, MeResponse } from "@/shared/api";
import { bytesToHex } from "@/shared/math";
import {
  getAnalyticsCorrelationHeaders,
  identifyAnalyticsUser,
  resetAnalyticsUser,
  trackEvent,
} from "../analytics";
import * as api from "../api/client";
import { getAttestationHeaders, notifySessionExpired } from "../api/client";
import { apiConfig } from "../api/config";
import { ApiRequestError } from "../api/errors";
import { timeoutSignal } from "../api/timeout";
import { clearCachedEntitlement, writeCachedEntitlement } from "../pricing/entitlementStore";
import { identifyPurchasesUser, resetPurchasesUser } from "../pricing/purchases";
import { storage, subscribeToKey } from "../storage/mmkv";
import { syncOnSignIn } from "../sync/cloudSync";
import { clearSyncMetadata, SYNC_SECTION_HASHES_KEY, SYNCED_AT_KEY } from "../sync/syncPayload";
import {
  buildOAuthStartUrl,
  createOAuthExchangeCoalescer,
  formatAppleFullName,
  isAuthRequiredError,
  parseOAuthCallbackUrl,
  resolveNativeGoogleSignInConfig,
  resolvePersistedSessionUser,
  resolveSessionUpdates,
  shouldFallbackNativeGoogleError,
} from "./authHelpers";
import "./secureTokenStorage";
import {
  AUTH_SESSION_KEY,
  clearAuthSession,
  readAuthSession,
  writeAuthSession,
  type AuthUser,
  type StoredAuthSession,
} from "./sessionStore";

WebBrowser.maybeCompleteAuthSession();

export type SignInResult = {
  session: StoredAuthSession;
  me?: MeResponse;
  syncResult: "restored" | "backed_up" | "skipped";
};

function getGoogleSignInConfig(): { webClientId: string; iosClientId?: string } | null {
  const extra = Constants.expoConfig?.extra as
    | { google?: { webClientId?: string; iosClientId?: string; iosUrlScheme?: string } }
    | undefined;
  return resolveNativeGoogleSignInConfig({
    platform: Platform.OS,
    webClientId: extra?.google?.webClientId,
    iosClientId: extra?.google?.iosClientId,
    iosUrlScheme: extra?.google?.iosUrlScheme,
  });
}

async function authPostRaw(
  path: string,
  body: unknown,
  token?: string,
): Promise<{ data: Record<string, unknown>; headers: Headers }> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
    Origin: "ripe://",
    ...getAnalyticsCorrelationHeaders(),
    ...(await getAttestationHeaders(path)),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const timeout = timeoutSignal(apiConfig.timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${apiConfig.baseUrl}${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      ...(typeof document !== "undefined" ? { credentials: "include" as const } : {}),
      signal: timeout.signal,
    });
  } catch (error) {
    throw new ApiRequestError(
      timeout.timedOut() ? "timeout" : "offline",
      error instanceof Error ? error.message : "Network error",
    );
  } finally {
    timeout.clear();
  }

  const data = (await res.json().catch(() => null)) as
    | ({ message?: string; error?: { code?: string; message?: string } } & Record<string, unknown>)
    | null;
  if (!res.ok) {
    if (res.status === 401 && token) {
      clearCachedEntitlement(storage);
      clearAuthSession(storage);
      notifySessionExpired();
    }
    const message = data?.error?.message ?? data?.message ?? `Auth failed (${res.status})`;
    const code =
      res.status === 401
        ? "unauthorized"
        : res.status === 403
          ? "forbidden"
          : res.status === 429
            ? "rate_limited"
            : res.status >= 500
              ? "internal"
              : "bad_request";
    throw new ApiRequestError(code, message, res.status);
  }
  return { data: data ?? {}, headers: res.headers };
}

async function finalizeSession(params: {
  token: string;
  user: { id: string; email: string; name?: string; region?: string };
  region?: string;
  displayName?: string;
}): Promise<SignInResult> {
  const { updates, nextName, nextRegion } = resolveSessionUpdates({
    existingEmail: params.user.email,
    existingName: params.user.name,
    existingRegion: params.user.region,
    requestedRegion: params.region,
    displayName: params.displayName,
  });

  let updateSucceeded = false;
  if (Object.keys(updates).length > 0) {
    try {
      await authPostRaw("/api/auth/update-user", updates, params.token);
      updateSucceeded = true;
    } catch (err) {
      if (isAuthRequiredError(err)) {
        throw err;
      }
      updateSucceeded = false;
    }
  }

  const persisted = resolvePersistedSessionUser({
    existingEmail: params.user.email,
    existingName: params.user.name,
    existingRegion: params.user.region,
    nextName,
    nextRegion,
    updateSucceeded,
  });

  const user: AuthUser = {
    id: params.user.id,
    email: params.user.email,
    name: persisted.name,
    region: persisted.region,
  };
  const session: StoredAuthSession = { token: params.token, user };
  writeAuthSession(storage, session);

  const rcIdentified = await identifyPurchasesUser(session.user.id);
  if (rcIdentified) {
    await api.syncBillingEntitlement({ source: "revenuecat" }).catch((err: unknown) => {
      console.warn("[auth] failed to sync RevenueCat entitlement:", err);
    });
  }
  let me: MeResponse | undefined;
  try {
    me = await api.getMe();
    writeCachedEntitlement(storage, { entitlement: me.entitlement, quota: me.quota });
  } catch (err) {
    if (isAuthRequiredError(err)) {
      clearCachedEntitlement(storage);
      clearAuthSession(storage);
      throw err;
    }
    // Keep the verified local session if /v1/me hits a transient network failure.
  }
  const syncResult = await syncOnSignIn().catch(() => "skipped" as const);
  identifyAnalyticsUser(
    session.user.id,
    undefined,
    me?.entitlement,
    session.user.region,
  );
  return { session, me, syncResult };
}

export async function fetchAuthProviders(): Promise<AuthProvidersResponse> {
  try {
    return await api.getAuthProviders();
  } catch {
    return {
      emailOtp: true,
      apple: false,
      google: false,
      appleNativeBundleId: Platform.OS === "ios" ? "com.ripe.app" : undefined,
    };
  }
}

export async function sendEmailOtp(email: string): Promise<void> {
  await authPostRaw("/api/auth/email-otp/send-verification-otp", {
    email: email.trim().toLowerCase(),
    type: "sign-in",
  });
}

export async function verifyEmailOtp(
  email: string,
  otp: string,
  region?: string,
): Promise<SignInResult> {
  const normalizedEmail = email.trim().toLowerCase();
  const { data, headers } = await authPostRaw("/api/auth/sign-in/email-otp", {
    email: normalizedEmail,
    otp: otp.trim(),
  });

  const token = (typeof data.token === "string" ? data.token : null) ?? headers.get("set-auth-token");
  const user = data.user as { id?: string; email?: string; name?: string; region?: string } | undefined;
  if (!token || !user?.id || !user.email) {
    throw new Error("Sign-in succeeded without a session token");
  }

  return finalizeSession({
    token,
    user: { id: user.id, email: user.email, name: user.name, region: user.region },
    region,
  });
}

async function signInWithIdToken(params: {
  provider: "apple" | "google";
  idToken: string;
  nonce?: string;
  region?: string;
  displayName?: string;
}): Promise<SignInResult> {
  const { data, headers } = await authPostRaw("/api/auth/sign-in/social", {
    provider: params.provider,
    idToken: {
      token: params.idToken,
      ...(params.nonce ? { nonce: params.nonce } : {}),
    },
  });

  const token = (typeof data.token === "string" ? data.token : null) ?? headers.get("set-auth-token");
  const user = data.user as { id?: string; email?: string; name?: string; region?: string } | undefined;
  if (!token || !user?.id || !user.email) {
    throw new Error(`${params.provider} sign-in did not return a valid session`);
  }

  return finalizeSession({
    token,
    user: { id: user.id, email: user.email, name: user.name, region: user.region },
    region: params.region,
    displayName: params.displayName,
  });
}

const coalesceOAuthExchange = createOAuthExchangeCoalescer<SignInResult>();

async function signInWithOAuthBrowser(
  provider: "google" | "apple",
  region?: string,
): Promise<SignInResult | null> {
  const redirectUri = Linking.createURL("auth/callback");
  const startUrl = buildOAuthStartUrl({
    baseUrl: apiConfig.baseUrl,
    provider,
    redirectUri,
  });

  const result = await WebBrowser.openAuthSessionAsync(startUrl, redirectUri);
  if (
    result.type === WebBrowser.WebBrowserResultType.CANCEL ||
    result.type === WebBrowser.WebBrowserResultType.DISMISS
  ) {
    return null;
  }
  if (result.type !== "success" || !result.url) {
    throw new Error(`Could not complete ${provider} sign-in`);
  }

  const parsed = parseOAuthCallbackUrl(result.url);
  if (parsed.error) {
    throw new Error(parsed.error);
  }
  if (!parsed.code) {
    throw new Error("Missing sign-in confirmation code");
  }

  return completeOAuthCodeExchange(parsed.code, region);
}

/** Completes an OAuth handoff code, coalescing concurrent browser + deep-link deliveries. */
export function completeOAuthCodeExchange(
  code: string,
  region?: string,
): Promise<SignInResult> {
  return coalesceOAuthExchange(code, async (trimmed) => {
    const exchanged = await api.exchangeOAuthCode({ code: trimmed });
    return finalizeSession({
      token: exchanged.token,
      user: exchanged.user,
      region,
    });
  });
}

async function getNativeAppleToken(): Promise<
  { status: "ok"; idToken: string; nonce: string; displayName?: string } | { status: "cancelled" }
> {
  const rawNonce = bytesToHex(Crypto.getRandomBytes(16));
  const hashedNonce = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    rawNonce,
  );
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
    if (!credential.identityToken) {
      throw new Error("Apple did not return an identity token");
    }
    return {
      status: "ok",
      idToken: credential.identityToken,
      nonce: rawNonce,
      displayName: formatAppleFullName(credential.fullName),
    };
  } catch (err) {
    const code = (err as { code?: string } | null)?.code;
    if (code === "ERR_REQUEST_CANCELED" || code === "ERR_CANCELED") {
      return { status: "cancelled" };
    }
    throw err;
  }
}

async function tryNativeGoogleToken(): Promise<
  { status: "ok"; idToken: string } | { status: "cancelled" } | { status: "unavailable" }
> {
  const config = getGoogleSignInConfig();
  if (!config) {
    return { status: "unavailable" };
  }
  let mod: typeof import("@react-native-google-signin/google-signin");
  try {
    mod = await import("@react-native-google-signin/google-signin");
  } catch {
    return { status: "unavailable" };
  }
  try {
    mod.GoogleSignin.configure(config);
    await mod.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await mod.GoogleSignin.signIn();
    if (mod.isCancelledResponse(response)) {
      return { status: "cancelled" };
    }
    if (!mod.isSuccessResponse(response)) {
      return { status: "unavailable" };
    }
    const idToken = response.data.idToken ?? (await mod.GoogleSignin.getTokens()).idToken;
    if (!idToken) throw new Error("Google did not return an ID token");
    return { status: "ok", idToken };
  } catch (err) {
    if (mod.isErrorWithCode(err) && err.code === mod.statusCodes.SIGN_IN_CANCELLED) {
      return { status: "cancelled" };
    }
    if (shouldFallbackNativeGoogleError(err, mod.statusCodes.PLAY_SERVICES_NOT_AVAILABLE)) {
      return { status: "unavailable" };
    }
    throw err;
  }
}

export async function signInWithApple(region?: string): Promise<SignInResult | null> {
  if (Platform.OS === "ios" && (await AppleAuthentication.isAvailableAsync())) {
    const res = await getNativeAppleToken();
    if (res.status === "cancelled") return null;
    return signInWithIdToken({
      provider: "apple",
      idToken: res.idToken,
      nonce: res.nonce,
      region,
      displayName: res.displayName,
    });
  }

  return signInWithOAuthBrowser("apple", region);
}

export async function signInWithGoogle(region?: string): Promise<SignInResult | null> {
  const native = await tryNativeGoogleToken();
  if (native.status === "cancelled") return null;
  if (native.status === "ok") {
    return signInWithGoogleIdToken(native.idToken, region);
  }
  return signInWithOAuthBrowser("google", region);
}

export async function signInWithGoogleIdToken(
  idToken: string,
  region?: string,
): Promise<SignInResult> {
  return signInWithIdToken({
    provider: "google",
    idToken,
    region,
  });
}

async function linkSocialViaBrowser(provider: "google" | "apple"): Promise<boolean> {
  const { ticket } = await api.createOAuthLinkTicket(provider);
  const redirectUri = Linking.createURL("auth/callback");
  const startUrl = buildOAuthStartUrl({
    baseUrl: apiConfig.baseUrl,
    provider,
    redirectUri,
    linkTicket: ticket,
  });
  const result = await WebBrowser.openAuthSessionAsync(startUrl, redirectUri);
  if (
    result.type === WebBrowser.WebBrowserResultType.CANCEL ||
    result.type === WebBrowser.WebBrowserResultType.DISMISS
  ) {
    return false;
  }
  if (result.type !== "success" || !result.url) {
    throw new Error(`Could not link ${provider} account`);
  }
  const parsed = parseOAuthCallbackUrl(result.url);
  if (parsed.error) throw new Error(parsed.error);
  if (!parsed.linked && !parsed.code) {
    throw new Error(`Could not confirm ${provider} account link`);
  }
  return true;
}

export async function linkAppleAccount(): Promise<MeResponse | null> {
  const session = readAuthSession(storage);
  if (!session?.token) throw new Error("Sign in required");

  if (Platform.OS === "ios" && (await AppleAuthentication.isAvailableAsync())) {
    const res = await getNativeAppleToken();
    if (res.status === "cancelled") return null;
    await authPostRaw(
      "/api/auth/link-social",
      { provider: "apple", idToken: { token: res.idToken, nonce: res.nonce } },
      session.token,
    );
    return api.getMe();
  }

  const linked = await linkSocialViaBrowser("apple");
  return linked ? api.getMe() : null;
}

export async function linkGoogleAccount(): Promise<MeResponse | null> {
  const session = readAuthSession(storage);
  if (!session?.token) throw new Error("Sign in required");

  const native = await tryNativeGoogleToken();
  if (native.status === "cancelled") return null;
  if (native.status === "ok") {
    await authPostRaw(
      "/api/auth/link-social",
      { provider: "google", idToken: { token: native.idToken } },
      session.token,
    );
    return api.getMe();
  }

  const linked = await linkSocialViaBrowser("google");
  return linked ? api.getMe() : null;
}

async function signOutNativeGoogle(): Promise<void> {
  const config = getGoogleSignInConfig();
  if (!config) return;
  try {
    const mod = await import("@react-native-google-signin/google-signin");
    mod.GoogleSignin.configure(config);
    await mod.GoogleSignin.signOut();
  } catch {
    // Non-fatal if native Google Sign-In wasn't initialized or isn't linked in binary.
  }
}

function clearLocalAuthState(clearAllSync: boolean, clearMilestones: boolean): void {
  clearCachedEntitlement(storage);
  if (clearAllSync) {
    clearSyncMetadata(storage);
  } else {
    storage.delete(SYNC_SECTION_HASHES_KEY);
    storage.delete(SYNCED_AT_KEY);
  }
  void resetPurchasesUser();
  void signOutNativeGoogle();
  clearAuthSession(storage);
  resetAnalyticsUser({ clearMilestones });
}

export async function signOut(reason: "user" | "reset" = "user"): Promise<void> {
  const session = readAuthSession(storage);
  trackEvent("auth_signed_out", { reason });
  if (session?.token) {
    await authPostRaw("/api/auth/sign-out", {}, session.token).catch(() => undefined);
  }
  clearLocalAuthState(false, reason === "reset");
}

export async function revokeOtherSessions(): Promise<number> {
  const { revokedCount } = await api.revokeOtherSessions();
  return revokedCount;
}

export async function deleteAccount(): Promise<void> {
  await api.deleteAccount();
  trackEvent("account_deleted", { source: "client" });
  clearLocalAuthState(true, true);
}

/** Whether someone is signed in right now; `useAuthSession` follows changes. */
export function isSignedIn(): boolean {
  return readAuthSession(storage) !== null;
}

export function useAuthSession() {
  const [session, setSession] = useState<StoredAuthSession | null>(() => readAuthSession(storage));

  useEffect(() => {
    setSession(readAuthSession(storage));
    return subscribeToKey(AUTH_SESSION_KEY, () => {
      setSession(readAuthSession(storage));
    });
  }, []);

  return session;
}
