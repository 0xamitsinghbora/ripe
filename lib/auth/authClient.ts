import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import type { AuthProvidersResponse, MeResponse } from "@/shared/api";
import * as api from "../api/client";
import { apiConfig } from "../api/config";
import { clearCachedEntitlement, writeCachedEntitlement } from "../pricing/entitlementStore";
import { identifyPurchasesUser, resetPurchasesUser } from "../pricing/purchases";
import { storage, subscribeToKey } from "../storage/mmkv";
import { syncOnSignIn } from "../sync/cloudSync";
import { SYNC_SECTION_HASHES_KEY } from "../sync/syncPayload";
import {
  buildOAuthStartUrl,
  formatAppleFullName,
  parseOAuthCallbackUrl,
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
  me: MeResponse;
  syncResult: "restored" | "backed_up" | "skipped";
};

async function authPostRaw(
  path: string,
  body: unknown,
  token?: string,
): Promise<{ data: Record<string, unknown>; headers: Headers }> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
    Origin: "ripe://",
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${apiConfig.baseUrl}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => null)) as
    | ({ message?: string; error?: { message?: string } } & Record<string, unknown>)
    | null;
  if (!res.ok) {
    throw new Error(data?.error?.message ?? data?.message ?? `Auth failed (${res.status})`);
  }
  return { data: data ?? {}, headers: res.headers };
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function finalizeSession(params: {
  token: string;
  user: { id: string; email: string; name?: string; region?: string };
  region?: string;
  displayName?: string;
}): Promise<SignInResult> {
  const normalizedEmail = params.user.email.trim().toLowerCase();
  const nextName = params.displayName?.trim() || params.user.name || normalizedEmail.split("@")[0] || "User";
  const nextRegion = params.region?.trim().toUpperCase() || params.user.region || "IN";

  const updates: Record<string, string> = {};
  if (nextRegion && params.user.region !== nextRegion) updates.region = nextRegion;
  if (params.displayName?.trim() && params.user.name !== params.displayName.trim()) {
    updates.name = params.displayName.trim();
  }
  if (Object.keys(updates).length > 0) {
    await authPostRaw("/api/auth/update-user", updates, params.token).catch(() => undefined);
  }

  const user: AuthUser = {
    id: params.user.id,
    email: params.user.email,
    name: nextName,
    region: nextRegion,
  };
  const session: StoredAuthSession = { token: params.token, user };
  writeAuthSession(storage, session);

  const rcIdentified = await identifyPurchasesUser(session.user.id);
  if (rcIdentified) {
    await api.syncBillingEntitlement({ source: "revenuecat" }).catch(() => undefined);
  }
  const syncResult = await syncOnSignIn().catch(() => "skipped" as const);
  const me = await api.getMe();
  writeCachedEntitlement(storage, { entitlement: me.entitlement, quota: me.quota });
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
  region = "IN",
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

async function signInWithOAuthBrowser(
  provider: "google" | "apple",
  region = "IN",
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

  const exchanged = await api.exchangeOAuthCode({ code: parsed.code });
  return finalizeSession({
    token: exchanged.token,
    user: exchanged.user,
    region,
  });
}

export async function signInWithApple(region = "IN"): Promise<SignInResult | null> {
  if (Platform.OS === "ios" && (await AppleAuthentication.isAvailableAsync())) {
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

      return await signInWithIdToken({
        provider: "apple",
        idToken: credential.identityToken,
        nonce: rawNonce,
        region,
        displayName: formatAppleFullName(credential.fullName),
      });
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      if (code === "ERR_REQUEST_CANCELED" || code === "ERR_CANCELED") {
        return null;
      }
      throw err;
    }
  }

  return signInWithOAuthBrowser("apple", region);
}

export async function signInWithGoogle(region = "IN"): Promise<SignInResult | null> {
  return signInWithOAuthBrowser("google", region);
}

export async function signInWithGoogleIdToken(
  idToken: string,
  region = "IN",
): Promise<SignInResult> {
  return signInWithIdToken({
    provider: "google",
    idToken,
    region,
  });
}

export async function signOut(): Promise<void> {
  const session = readAuthSession(storage);
  if (session?.token) {
    await authPostRaw("/api/auth/sign-out", {}, session.token).catch(() => undefined);
  }
  clearCachedEntitlement(storage);
  storage.delete(SYNC_SECTION_HASHES_KEY);
  void resetPurchasesUser();
  clearAuthSession(storage);
}

export async function deleteAccount(): Promise<void> {
  await api.deleteAccount();
  clearCachedEntitlement(storage);
  storage.delete(SYNC_SECTION_HASHES_KEY);
  void resetPurchasesUser();
  clearAuthSession(storage);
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
