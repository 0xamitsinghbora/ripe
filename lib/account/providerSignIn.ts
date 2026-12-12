import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Crypto from "expo-crypto";
import type { AuthProvider, ProviderSignInRequest } from "@/shared/api";

/**
 * Native Apple / Google sign-in. Each returns what the server needs to verify
 * the person (an ID token, plus a nonce for Apple), or null when they backed
 * out. The server exchange lives in account.ts.
 *
 * The native modules are loaded lazily so a binary built without them (an
 * older dev client) still runs; the buttons just stay hidden.
 */

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string | undefined>;
const googleWebClientId = extra.googleWebClientId;
const googleIosClientId = extra.googleIosClientId;

/** Thrown for failures worth telling the person about (not cancellation). */
export class ProviderSignInError extends Error {
  constructor(
    readonly provider: AuthProvider,
    readonly code: string,
    message: string
  ) {
    super(message);
  }
}

export async function isAppleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== "ios") return false;
  try {
    const AppleAuthentication = await import("expo-apple-authentication");
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

export function isGoogleSignInAvailable(): boolean {
  if (!googleWebClientId) return false;
  // iOS also needs its own client id (and the URL scheme baked into the build).
  if (Platform.OS === "ios" && !googleIosClientId) return false;
  return Platform.OS === "ios" || Platform.OS === "android";
}

export async function getAppleCredential(): Promise<ProviderSignInRequest | null> {
  const AppleAuthentication = await import("expo-apple-authentication");
  // Apple puts SHA-256(nonce) in the token; the server checks it against the
  // raw nonce, so a token lifted from elsewhere can't be replayed here.
  const nonce = Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hashedNonce,
    });
    if (!credential.identityToken) {
      throw new ProviderSignInError("apple", "no_token", "Apple didn't return a sign-in token.");
    }
    return { idToken: credential.identityToken, nonce };
  } catch (error) {
    if (isCode(error, "ERR_REQUEST_CANCELED")) return null;
    if (error instanceof ProviderSignInError) throw error;
    throw new ProviderSignInError("apple", codeOf(error), messageOf(error));
  }
}

let googleConfigured = false;

export async function getGoogleCredential(): Promise<ProviderSignInRequest | null> {
  const { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } = await import(
    "@react-native-google-signin/google-signin"
  );
  if (!googleConfigured) {
    GoogleSignin.configure({ webClientId: googleWebClientId, iosClientId: googleIosClientId });
    googleConfigured = true;
  }
  try {
    if (Platform.OS === "android") {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    }
    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response)) return null;
    const { idToken } = response.data;
    // Ripe keeps its own session; forget Google's so the account picker
    // shows again next time (switching accounts, or after signing out).
    void GoogleSignin.signOut().catch(() => undefined);
    if (!idToken) {
      throw new ProviderSignInError("google", "no_token", "Google didn't return a sign-in token.");
    }
    return { idToken };
  } catch (error) {
    if (isErrorWithCode(error)) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED || error.code === statusCodes.IN_PROGRESS) return null;
      throw new ProviderSignInError("google", error.code, error.message);
    }
    if (error instanceof ProviderSignInError) throw error;
    throw new ProviderSignInError("google", codeOf(error), messageOf(error));
  }
}

function isCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === code;
}

function codeOf(error: unknown): string {
  const code = typeof error === "object" && error !== null ? (error as { code?: unknown }).code : undefined;
  return typeof code === "string" ? code : "unknown";
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Sign-in failed";
}
