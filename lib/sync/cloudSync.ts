import * as api from "../api/client";
import { readAuthSession } from "../auth/sessionStore";
import { storage } from "../storage/mmkv";
import {
  applySyncPayload,
  buildDeltaSyncPayload,
  buildSyncPayload,
  hasLocalProfileOnboarded,
  recordSyncedSectionHashes,
} from "./syncPayload";

/** Uploads only changed MMKV sections to Postgres when signed in. */
export async function pushCloudSync(): Promise<boolean> {
  if (!readAuthSession(storage)) return false;
  const { payload, hasChanges } = buildDeltaSyncPayload(storage);
  if (!hasChanges) return true;
  await api.putSyncState(payload);
  recordSyncedSectionHashes(storage, payload);
  return true;
}

/** Pulls the cloud snapshot from Postgres and restores it into MMKV. */
export async function pullCloudSync(): Promise<boolean> {
  if (!readAuthSession(storage)) return false;
  const remote = await api.getSyncState();
  if (!remote.updatedAt) return false;
  applySyncPayload(storage, remote);
  recordSyncedSectionHashes(storage, remote);
  return true;
}

/**
 * Runs right after sign-in:
 * - On a fresh/un-onboarded phone that has a cloud backup, restores cloud data.
 * - Otherwise pushes existing local MMKV data up to Postgres so nothing is lost.
 */
export async function syncOnSignIn(): Promise<"restored" | "backed_up" | "skipped"> {
  if (!readAuthSession(storage)) return "skipped";
  const remote = await api.getSyncState();
  const localOnboarded = hasLocalProfileOnboarded(storage);
  if (!localOnboarded && remote.updatedAt && remote.profile) {
    applySyncPayload(storage, remote);
    recordSyncedSectionHashes(storage, remote);
    return "restored";
  }
  const full = buildSyncPayload(storage);
  await api.putSyncState(full);
  recordSyncedSectionHashes(storage, full);
  return "backed_up";
}
