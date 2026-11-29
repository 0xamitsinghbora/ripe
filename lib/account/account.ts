import { useEffect, useMemo, useState } from "react";
import { useMMKVString } from "react-native-mmkv";
import type { AccountInfo, EmailVerifyResponse } from "@/shared/api";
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
export async function confirmSignInCode(email: string, code: string): Promise<EmailVerifyResponse["mode"]> {
  const result = await api.verifyEmailSignIn(email.trim(), code.trim());
  await setSession(result);
  track("signed_in", { mode: result.mode });
  if (result.mode === "switched") {
    await replaceLocalDataFromServer();
  } else {
    void syncNow();
  }
  return result.mode;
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
