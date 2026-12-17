import * as api from "../api/client";
import { readAuthSession } from "../auth/sessionStore";
import { storage } from "../storage/mmkv";
import { applySyncPayload, buildSyncPayload, hasLocalProfileOnboarded } from "./syncPayload";

/** Uploads the current local MMKV snapshot to Postgres when signed in. */
export async function pushCloudSync(): Promise<boolean> {
  if (!readAuthSession(storage)) return false;
  const payload = buildSyncPayload(storage);
  await api.putSyncState(payload);
  return true;
}

/** Pulls the cloud snapshot from Postgres and restores it into MMKV. */
export async function pullCloudSync(): Promise<boolean> {
  if (!readAuthSession(storage)) return false;
  const remote = await api.getSyncState();
  if (!remote.updatedAt) return false;
  applySyncPayload(storage, remote);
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
    return "restored";
  }
  await api.putSyncState(buildSyncPayload(storage));
  return "backed_up";
}
