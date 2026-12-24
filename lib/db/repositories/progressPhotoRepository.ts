import { Directory, File, Paths } from "expo-file-system";
import { deleteProgressPhotoRemote } from "@/lib/api/client";
import { mergeRemoteProgressPhotos, type PhotoPose, type ProgressPhoto } from "@/lib/progress/progressPhotos";
import logError from "@/lib/utils/logError";
import { readJson, useStoredJson, writeJson } from "../../storage/mmkv";
import generateId from "../id";

/** Local metadata index for progress photos (automatically backed up to `ripe-progress`). */
export const PROGRESS_PHOTOS_KEY = "progress_photos";

export function getProgressPhotos(): ProgressPhoto[] {
  return readJson<ProgressPhoto[]>(PROGRESS_PHOTOS_KEY, []);
}

/** Every progress photo, updating when one is added or deleted. */
export function useProgressPhotos(): ProgressPhoto[] {
  return useStoredJson<ProgressPhoto[]>(PROGRESS_PHOTOS_KEY, [])[0];
}

/** Copies a captured photo into app storage and records it. */
export function addProgressPhoto(sourceUri: string, pose: PhotoPose, weightKg?: number, now = Date.now()): ProgressPhoto {
  const dir = new Directory(Paths.document, "progress");
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const id = generateId();
  const dest = new File(dir, `${id}.jpg`);
  new File(sourceUri).copy(dest);
  const photo: ProgressPhoto = { id, takenAt: now, pose, uri: dest.uri, ...(weightKg !== undefined ? { weightKg } : {}) };
  writeJson(PROGRESS_PHOTOS_KEY, [...getProgressPhotos(), photo]);
  return photo;
}

/** Records the server `progress_photos.id` after automatic background backup succeeds. */
export function setProgressPhotoRemoteId(localId: string, remoteId: string): void {
  const photos = getProgressPhotos();
  const idx = photos.findIndex((p) => p.id === localId);
  if (idx === -1 || photos[idx]?.remoteId === remoteId) return;
  const next = photos.map((p, i) => (i === idx ? { ...p, remoteId } : p));
  writeJson(PROGRESS_PHOTOS_KEY, next);
}

/** Merges server-backed progress photos into the local index without duplicating existing items. */
export function mergeProgressPhotosFromRemote(
  remote: readonly { id: string; kind: "skin" | "body"; createdAt: string }[],
): void {
  const current = getProgressPhotos();
  const merged = mergeRemoteProgressPhotos(current, remote);
  if (merged.length !== current.length) {
    writeJson(PROGRESS_PHOTOS_KEY, merged);
  }
}

/** Deletes the record, the local file, and the remote cloud backup when present. */
export function deleteProgressPhoto(id: string): void {
  const photos = getProgressPhotos();
  const target = photos.find((p) => p.id === id);
  writeJson(PROGRESS_PHOTOS_KEY, photos.filter((p) => p.id !== id));
  if (!target) return;
  if (target.uri) {
    const file = new File(target.uri);
    if (file.exists) file.delete();
  }
  if (target.remoteId) {
    void deleteProgressPhotoRemote(target.remoteId).catch((error: unknown) => {
      logError("delete remote progress photo", error);
    });
  }
}

/** Deletes every progress photo and its file: for a full app reset. */
export function resetProgressPhotos(): void {
  writeJson(PROGRESS_PHOTOS_KEY, []);
  const dir = new Directory(Paths.document, "progress");
  if (dir.exists) dir.delete();
}
