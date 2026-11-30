import { useEffect, useMemo, useState } from "react";
import { useMMKVString } from "react-native-mmkv";
import type { AccountInfo, AuthProvider, SignInResponse } from "@/shared/api";
import * as api from "../api/client";
import { ACCOUNT_KEY, clearSession, setSession } from "../api/session";
import {
  getSyncStatus,
  replaceLocalDataFromServer,
  subscribeToSyncStatus,
  syncNow,
  wipeLocalData,
  type SyncStatus,
} from "../sync/engine";
import { storage } from "../storage/mmkv";
import logError from "../utils/logError";
import { resetIdentity, track } from "../analytics/events";
import { getAppleCredential, getGoogleCredential, ProviderSignInError } from "./providerSignIn";

/**
 * Account actions for the UI. Signing in, out and deleting all change which
 * data lives on the device, so they go through here rather than the API.
 */

export async function requestSignInCode(email: string): Promise<void> {
  await api.startEmailSignIn(email.trim());
  track("sign_in_code_requested");
}

/**
 * Verifies the emailed code.
 *
 * - `linked`: this device's guest account now has the email; nothing moves.
 * - `switched`: the email belongs to another account; this device's synced
 *   data is replaced by that account's (the restore on a new phone).
 */
export async function confirmSignInCode(email: string, code: string): Promise<SignInResponse["mode"]> {
  const result = await api.verifyEmailSignIn(email.trim(), code.trim());
  return finishSignIn(result, "email");
}

/**
 * Signs in with Apple or Google: the native sheet, then the server exchange.
 * Same outcomes as `confirmSignInCode`; null when the person cancelled.
 */
export async function signInWithProvider(provider: AuthProvider): Promise<SignInResponse["mode"] | null> {
  let credential;
  try {
    credential = provider === "apple" ? await getAppleCredential() : await getGoogleCredential();
  } catch (error) {
    if (error instanceof ProviderSignInError) {
      track("sign_in_failed", { method: provider, code: error.code });
      logError(`${provider} sign-in failed`, error);
    }
    throw error;
  }
  if (!credential) return null;
  const result = await api.signInWithProvider(provider, credential);
  return finishSignIn(result, provider);
}

async function finishSignIn(
  result: SignInResponse,
  method: "email" | AuthProvider
): Promise<SignInResponse["mode"]> {
  await setSession(result);
  track("signed_in", { mode: result.mode, method });
  if (result.mode === "switched") {
    await replaceLocalDataFromServer();
  } else {
    void syncNow();
  }
  return result.mode;
}

const PROVIDER_NAMES: Record<AuthProvider, string> = { apple: "Apple", google: "Google" };

/** What to show for who is signed in: the email, else the provider. */
export function accountLabel(account: AccountInfo | null): string | null {
  if (!account) return null;
  if (account.email) return account.email;
  const provider = account.providers?.at(0);
  return provider ? PROVIDER_NAMES[provider] : null;
}

/** Signs out and clears this device. The data stays on the server. */
export async function signOut(): Promise<void> {
  // Make sure nothing logged offline is lost before the local copy goes.
  await syncNow();
  if (getSyncStatus().pending > 0) {
    throw new Error("Some changes haven't synced yet. Connect to the internet and try again.");
  }
  try {
    await api.logout();
  } catch (error) {
    logError("logout failed; clearing the device anyway", error);
  }
  track("signed_out");
  resetIdentity();
  wipeLocalData();
  await clearSession();
}

/** Permanently deletes the account and everything stored on the server. */
export async function deleteAccount(): Promise<void> {
  await api.deleteAccount();
  track("account_deleted");
  resetIdentity();
  wipeLocalData();
  await clearSession();
}

export function useAccount(): AccountInfo | null {
  const [raw] = useMMKVString(ACCOUNT_KEY, storage);
  return useMemo(() => (raw ? (JSON.parse(raw) as AccountInfo) : null), [raw]);
}

export function useSyncStatus(): SyncStatus {
  const [status, setStatus] = useState(getSyncStatus);
  useEffect(() => subscribeToSyncStatus(setStatus), []);
  return status;
}
