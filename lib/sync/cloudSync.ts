import { useMMKVNumber } from "react-native-mmkv";
import * as api from "../api/client";
import { trackEvent } from "../analytics";
import { readAuthSession } from "../auth/sessionStore";
import { storage } from "../storage/mmkv";
import { applyMcpInboxToStorage } from "./mcpInboxMerge";
import {
  applySyncPayload,
  buildDeltaSyncPayload,
  buildSyncPayload,
  clearSyncedUserData,
  hasLocalProfileOnboarded,
  readSyncOwnerUserId,
  recordSyncedSectionHashes,
  resolveSignInSyncAction,
  SYNCED_AT_KEY,
  writeSyncOwnerUserId,
} from "./syncPayload";

function markSynced(userId: string): void {
  writeSyncOwnerUserId(storage, userId);
  storage.set(SYNCED_AT_KEY, Date.now());
}

/** When this phone and the cloud last held the same data, or undefined. */
export function useSyncedAt(): number | undefined {
  return useMMKVNumber(SYNCED_AT_KEY, storage)[0];
}

/** Pulls and merges pending MCP assistant inbox items, returning IDs to ack after push succeeds. */
async function pullAndMergeMcpInbox(): Promise<string[]> {
  const { items } = await api.fetchMcpInbox();
  if (items.length === 0) return [];
  return applyMcpInboxToStorage(storage, items);
}

/** Uploads only changed MMKV sections to Postgres when signed in. */
export async function pushCloudSync(): Promise<boolean> {
  const session = readAuthSession(storage);
  if (!session) return false;
  const appliedInboxIds = await pullAndMergeMcpInbox();
  const { payload, hasChanges } = buildDeltaSyncPayload(storage);
  if (!hasChanges) {
    if (appliedInboxIds.length > 0) {
      await api.ackMcpInbox(appliedInboxIds);
    }
    markSynced(session.user.id);
    return true;
  }
  await api.putSyncState(payload);
  recordSyncedSectionHashes(storage, payload);
  if (appliedInboxIds.length > 0) {
    await api.ackMcpInbox(appliedInboxIds);
  }
  markSynced(session.user.id);
  trackEvent("cloud_sync_completed", { direction: "push", result: "backed_up" });
  return true;
}

/** Pulls the cloud snapshot from Postgres and restores it into MMKV. */
export async function pullCloudSync(): Promise<boolean> {
  const session = readAuthSession(storage);
  if (!session) return false;
  const remote = await api.getSyncState();
  if (!remote.updatedAt) return false;
  const ownerUserId = readSyncOwnerUserId(storage);
  if (ownerUserId && ownerUserId !== session.user.id) {
    clearSyncedUserData(storage);
  }
  applySyncPayload(storage, remote);
  recordSyncedSectionHashes(storage, remote);
  markSynced(session.user.id);
  trackEvent("cloud_sync_completed", { direction: "pull", result: "restored" });
  return true;
}

/**
 * Runs right after sign-in:
 * - On a fresh/un-onboarded phone (or when switching to an account with a cloud backup),
 *   restores that account's cloud data without leaking a previous user's local logs.
 * - Avoids overwriting a new user's empty cloud state with a different user's local data.
 * - Otherwise pushes existing local MMKV data up to Postgres so nothing is lost.
 */
export async function syncOnSignIn(): Promise<"restored" | "backed_up" | "skipped"> {
  const session = readAuthSession(storage);
  if (!session) return "skipped";
  const remote = await api.getSyncState();
  const action = resolveSignInSyncAction({
    localOnboarded: hasLocalProfileOnboarded(storage),
    ownerUserId: readSyncOwnerUserId(storage),
    signingInUserId: session.user.id,
    hasRemoteBackup: Boolean(remote.updatedAt && remote.profile),
  });

  if (action === "skip_foreign_local") {
    return "skipped";
  }

  if (action === "switch_and_restore") {
    clearSyncedUserData(storage);
    applySyncPayload(storage, remote);
    recordSyncedSectionHashes(storage, remote);
    markSynced(session.user.id);
    trackEvent("cloud_sync_completed", { direction: "sign_in", result: "restored" });
    return "restored";
  }

  if (action === "restore") {
    applySyncPayload(storage, remote);
    recordSyncedSectionHashes(storage, remote);
    markSynced(session.user.id);
    trackEvent("cloud_sync_completed", { direction: "sign_in", result: "restored" });
    return "restored";
  }

  const full = buildSyncPayload(storage);
  await api.putSyncState(full);
  recordSyncedSectionHashes(storage, full);
  markSynced(session.user.id);
  trackEvent("cloud_sync_completed", { direction: "sign_in", result: "backed_up" });
  return "backed_up";
}
